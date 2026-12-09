import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_MAX_FILE_BYTES,
  ERROR_CODES,
  FILE_CHUNK_BYTES,
  FILE_COMMAND_TYPES,
  MAX_TRANSFER_HISTORY,
  validateFileTransferCommand,
  validateSafeFileName,
} from '@pc-remote-connect/shared';
import { recordSecurityEvent } from '../utils/logger.js';

/**
 * Strictly confines a single sanitized file name within `transferRoot`.
 * Guards against path separators, traversal (`..`), Windows reserved names, and symlink escape.
 */
export function resolveConfinedTransferPath(transferRoot, rawFileName) {
  const safeCheck = validateSafeFileName(rawFileName);
  if (!safeCheck.ok) {
    return {
      ok: false,
      code: ERROR_CODES.PATH_TRAVERSAL_BLOCKED,
      message: safeCheck.reason,
    };
  }

  const rootResolved = path.resolve(transferRoot);
  fs.mkdirSync(rootResolved, { recursive: true });
  const rootReal = fs.realpathSync(rootResolved);
  const candidate = path.resolve(rootReal, safeCheck.fileName);

  if (candidate !== rootReal && !candidate.startsWith(rootReal + path.sep)) {
    return {
      ok: false,
      code: ERROR_CODES.PATH_TRAVERSAL_BLOCKED,
      message: 'Resolved path escaped sandboxed transfer folder.',
    };
  }

  if (fs.existsSync(candidate)) {
    const lstat = fs.lstatSync(candidate);
    if (lstat.isSymbolicLink()) {
      return {
        ok: false,
        code: ERROR_CODES.PATH_TRAVERSAL_BLOCKED,
        message: 'Symbolic links are not permitted in the transfer folder.',
      };
    }
    const candidateReal = fs.realpathSync(candidate);
    if (candidateReal !== rootReal && !candidateReal.startsWith(rootReal + path.sep)) {
      return {
        ok: false,
        code: ERROR_CODES.PATH_TRAVERSAL_BLOCKED,
        message: 'Target path symlink escaped transfer folder.',
      };
    }
  }

  return {
    ok: true,
    fileName: safeCheck.fileName,
    fullPath: candidate,
    rootDir: rootReal,
  };
}

/**
 * Manages bidirectional chunked file transfers inside a sandboxed PC transfer folder.
 * - Wi-Fi transport only
 * - Strict path traversal block
 * - Non-overwrite safety (rejects existing files with FILE_ALREADY_EXISTS)
 * - Configurable max file size limit
 * - Never executes uploaded files
 */
export class FileTransferManager {
  constructor({ transferDir, maxFileBytes = DEFAULT_MAX_FILE_BYTES } = {}) {
    this.transferDir = path.resolve(transferDir);
    this.maxFileBytes = maxFileBytes;
    fs.mkdirSync(this.transferDir, { recursive: true });

    /** @type {Map<string, object>} */
    this.activeUploads = new Map();
    /** @type {Map<string, object>} */
    this.activeDownloads = new Map();
    /** @type {Array<object>} */
    this.history = [];
  }

  _recordHistory(entry) {
    this.history.unshift({
      ...entry,
      updatedAt: new Date().toISOString(),
    });
    if (this.history.length > MAX_TRANSFER_HISTORY) {
      this.history.length = MAX_TRANSFER_HISTORY;
    }
  }

  listFiles() {
    fs.mkdirSync(this.transferDir, { recursive: true });
    const entries = fs.readdirSync(this.transferDir, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (entry.name.startsWith('.pcr-part-')) continue;
      if (!validateSafeFileName(entry.name).ok) continue;
      const fullPath = path.join(this.transferDir, entry.name);
      try {
        const stat = fs.lstatSync(fullPath);
        if (stat.isSymbolicLink() || !stat.isFile()) continue;
        files.push({
          fileName: entry.name,
          size: stat.size,
          modifiedAt: stat.mtime.toISOString(),
        });
      } catch {
        // Ignore unreadable transient entries
      }
    }
    files.sort((a, b) => (a.modifiedAt < b.modifiedAt ? 1 : -1));
    return files;
  }

  handleCommand(rawCommand, session) {
    if (!session || session.revoked) {
      return {
        ok: false,
        code: ERROR_CODES.UNAUTHORIZED,
        message: 'Authenticated active Wi-Fi session required for file transfers.',
      };
    }

    const parsed = validateFileTransferCommand(rawCommand);
    if (!parsed.success) {
      return {
        ok: false,
        code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
        message: 'File transfer command failed validation or contains an unsafe file name.',
      };
    }

    const command = parsed.data;
    const { type, payload = {} } = command;

    switch (type) {
      case FILE_COMMAND_TYPES.LIST:
        return {
          ok: true,
          transferData: {
            transferDir: this.transferDir,
            maxFileBytes: this.maxFileBytes,
            chunkBytes: FILE_CHUNK_BYTES,
            files: this.listFiles(),
          },
        };

      case FILE_COMMAND_TYPES.HISTORY:
        return {
          ok: true,
          transferData: {
            history: [...this.history],
          },
        };

      case FILE_COMMAND_TYPES.UPLOAD_INIT: {
        const resolved = resolveConfinedTransferPath(this.transferDir, payload.fileName);
        if (!resolved.ok) {
          recordSecurityEvent({
            level: 'warn',
            type: 'FILE_PATH_BLOCKED',
            message: resolved.message,
            meta: { deviceId: session.deviceId },
          });
          return resolved;
        }

        if (payload.size > this.maxFileBytes) {
          return {
            ok: false,
            code: ERROR_CODES.FILE_TOO_LARGE,
            message: `File exceeds PC transfer limit (${this.maxFileBytes} bytes).`,
          };
        }

        if (fs.existsSync(resolved.fullPath)) {
          return {
            ok: false,
            code: ERROR_CODES.FILE_ALREADY_EXISTS,
            message: `File "${resolved.fileName}" already exists in transfer folder. Refusing to overwrite.`,
          };
        }

        const transferId = crypto.randomUUID();
        const tempPath = path.join(resolved.rootDir, `.pcr-part-${transferId}`);
        const fd = fs.openSync(tempPath, 'wx');
        const totalChunks = payload.size === 0 ? 0 : Math.ceil(payload.size / FILE_CHUNK_BYTES);

        this.activeUploads.set(transferId, {
          transferId,
          direction: 'upload',
          sessionId: session.sessionId,
          deviceId: session.deviceId,
          fileName: resolved.fileName,
          targetPath: resolved.fullPath,
          tempPath,
          fd,
          declaredSize: payload.size,
          receivedBytes: 0,
          expectedIndex: 0,
          totalChunks,
          startedAt: new Date().toISOString(),
        });

        return {
          ok: true,
          transferData: {
            transferId,
            fileName: resolved.fileName,
            chunkBytes: FILE_CHUNK_BYTES,
            totalChunks,
            maxFileBytes: this.maxFileBytes,
          },
        };
      }

      case FILE_COMMAND_TYPES.UPLOAD_CHUNK: {
        const state = this.activeUploads.get(payload.transferId);
        if (!state || state.sessionId !== session.sessionId) {
          return {
            ok: false,
            code: ERROR_CODES.FILE_NOT_FOUND,
            message: 'Active upload session not found.',
          };
        }

        if (payload.index !== state.expectedIndex) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
            message: `Unexpected chunk index ${payload.index} (expected ${state.expectedIndex}).`,
          };
        }

        const chunkBuffer = Buffer.from(payload.dataBase64, 'base64');
        if (chunkBuffer.byteLength === 0 || chunkBuffer.byteLength > FILE_CHUNK_BYTES + 64) {
          return {
            ok: false,
            code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
            message: 'Invalid upload chunk size.',
          };
        }

        if (
          state.receivedBytes + chunkBuffer.byteLength > state.declaredSize ||
          state.receivedBytes + chunkBuffer.byteLength > this.maxFileBytes
        ) {
          this._abortUpload(state, 'size_overflow');
          return {
            ok: false,
            code: ERROR_CODES.FILE_TOO_LARGE,
            message: 'Uploaded byte count exceeded declared or maximum allowed file size.',
          };
        }

        fs.writeSync(state.fd, chunkBuffer);
        state.receivedBytes += chunkBuffer.byteLength;
        state.expectedIndex += 1;

        return {
          ok: true,
          transferData: {
            transferId: state.transferId,
            receivedBytes: state.receivedBytes,
            declaredSize: state.declaredSize,
            nextIndex: state.expectedIndex,
          },
        };
      }

      case FILE_COMMAND_TYPES.UPLOAD_COMPLETE: {
        const state = this.activeUploads.get(payload.transferId);
        if (!state || state.sessionId !== session.sessionId) {
          return {
            ok: false,
            code: ERROR_CODES.FILE_NOT_FOUND,
            message: 'Active upload session not found.',
          };
        }

        if (state.receivedBytes !== state.declaredSize) {
          this._abortUpload(state, 'incomplete_bytes');
          return {
            ok: false,
            code: ERROR_CODES.INVALID_MESSAGE_FORMAT,
            message: 'Upload incomplete: received byte count does not match declared file size.',
          };
        }

        this.activeUploads.delete(state.transferId);
        try {
          fs.closeSync(state.fd);
          if (fs.existsSync(state.targetPath)) {
            fs.rmSync(state.tempPath, { force: true });
            return {
              ok: false,
              code: ERROR_CODES.FILE_ALREADY_EXISTS,
              message: `File "${state.fileName}" already exists in transfer folder.`,
            };
          }
          fs.renameSync(state.tempPath, state.targetPath);
        } catch (error) {
          try {
            fs.rmSync(state.tempPath, { force: true });
          } catch {
            // Ignore temp cleanup error
          }
          return {
            ok: false,
            code: ERROR_CODES.UNKNOWN_ERROR,
            message: error instanceof Error ? error.message : 'Failed finalizing uploaded file.',
          };
        }

        this._recordHistory({
          transferId: state.transferId,
          direction: 'upload',
          fileName: state.fileName,
          size: state.receivedBytes,
          status: 'completed',
          deviceId: session.deviceId,
        });
        recordSecurityEvent({
          level: 'info',
          type: 'FILE_UPLOADED',
          message: `Received file "${state.fileName}" (${state.receivedBytes} bytes) into sandbox`,
          meta: { deviceId: session.deviceId },
        });

        return {
          ok: true,
          transferData: {
            transferId: state.transferId,
            fileName: state.fileName,
            size: state.receivedBytes,
            savedPath: state.targetPath,
          },
        };
      }

      case FILE_COMMAND_TYPES.DOWNLOAD_INIT: {
        const resolved = resolveConfinedTransferPath(this.transferDir, payload.fileName);
        if (!resolved.ok) {
          return resolved;
        }
        if (!fs.existsSync(resolved.fullPath)) {
          return {
            ok: false,
            code: ERROR_CODES.FILE_NOT_FOUND,
            message: `File "${resolved.fileName}" not found in transfer folder.`,
          };
        }
        const stat = fs.lstatSync(resolved.fullPath);
        if (!stat.isFile() || stat.isSymbolicLink()) {
          return {
            ok: false,
            code: ERROR_CODES.PATH_TRAVERSAL_BLOCKED,
            message: 'Only regular sandboxed files can be downloaded.',
          };
        }
        if (stat.size > this.maxFileBytes) {
          return {
            ok: false,
            code: ERROR_CODES.FILE_TOO_LARGE,
            message: `File exceeds PC transfer limit (${this.maxFileBytes} bytes).`,
          };
        }

        const transferId = crypto.randomUUID();
        const totalChunks = stat.size === 0 ? 0 : Math.ceil(stat.size / FILE_CHUNK_BYTES);
        this.activeDownloads.set(transferId, {
          transferId,
          direction: 'download',
          sessionId: session.sessionId,
          deviceId: session.deviceId,
          fileName: resolved.fileName,
          fullPath: resolved.fullPath,
          size: stat.size,
          totalChunks,
          startedAt: new Date().toISOString(),
        });

        return {
          ok: true,
          transferData: {
            transferId,
            fileName: resolved.fileName,
            size: stat.size,
            chunkBytes: FILE_CHUNK_BYTES,
            totalChunks,
          },
        };
      }

      case FILE_COMMAND_TYPES.DOWNLOAD_CHUNK: {
        const state = this.activeDownloads.get(payload.transferId);
        if (!state || state.sessionId !== session.sessionId) {
          return {
            ok: false,
            code: ERROR_CODES.FILE_NOT_FOUND,
            message: 'Active download session not found.',
          };
        }

        if (payload.index >= state.totalChunks) {
          this.activeDownloads.delete(state.transferId);
          this._recordHistory({
            transferId: state.transferId,
            direction: 'download',
            fileName: state.fileName,
            size: state.size,
            status: 'completed',
            deviceId: session.deviceId,
          });
          return {
            ok: true,
            transferData: {
              transferId: state.transferId,
              eof: true,
              dataBase64: '',
            },
          };
        }

        const offset = payload.index * FILE_CHUNK_BYTES;
        const readLength = Math.min(FILE_CHUNK_BYTES, state.size - offset);
        const buf = Buffer.alloc(readLength);
        const fd = fs.openSync(state.fullPath, 'r');
        try {
          fs.readSync(fd, buf, 0, readLength, offset);
        } finally {
          fs.closeSync(fd);
        }

        const isLast = payload.index + 1 >= state.totalChunks;
        if (isLast) {
          this.activeDownloads.delete(state.transferId);
          this._recordHistory({
            transferId: state.transferId,
            direction: 'download',
            fileName: state.fileName,
            size: state.size,
            status: 'completed',
            deviceId: session.deviceId,
          });
          recordSecurityEvent({
            level: 'info',
            type: 'FILE_DOWNLOADED',
            message: `Sent file "${state.fileName}" (${state.size} bytes) to paired Android device`,
            meta: { deviceId: session.deviceId },
          });
        }

        return {
          ok: true,
          transferData: {
            transferId: state.transferId,
            index: payload.index,
            eof: isLast,
            dataBase64: buf.toString('base64'),
          },
        };
      }

      case FILE_COMMAND_TYPES.CANCEL: {
        const up = this.activeUploads.get(payload.transferId);
        if (up && up.sessionId === session.sessionId) {
          this._abortUpload(up, 'cancelled');
          return { ok: true, transferData: { transferId: payload.transferId, cancelled: true } };
        }
        const down = this.activeDownloads.get(payload.transferId);
        if (down && down.sessionId === session.sessionId) {
          this.activeDownloads.delete(payload.transferId);
          this._recordHistory({
            transferId: down.transferId,
            direction: 'download',
            fileName: down.fileName,
            size: down.size,
            status: 'cancelled',
            deviceId: session.deviceId,
          });
          return { ok: true, transferData: { transferId: payload.transferId, cancelled: true } };
        }
        return {
          ok: false,
          code: ERROR_CODES.TRANSFER_CANCELLED,
          message: 'Transfer already finished or cancelled.',
        };
      }

      default:
        return {
          ok: false,
          code: ERROR_CODES.UNSUPPORTED_MESSAGE_TYPE,
          message: `Unsupported file transfer command: ${type}`,
        };
    }
  }

  _abortUpload(state, status = 'cancelled') {
    this.activeUploads.delete(state.transferId);
    try {
      fs.closeSync(state.fd);
    } catch {
      // Ignore close error
    }
    try {
      fs.rmSync(state.tempPath, { force: true });
    } catch {
      // Ignore cleanup error
    }
    this._recordHistory({
      transferId: state.transferId,
      direction: 'upload',
      fileName: state.fileName,
      size: state.receivedBytes,
      status,
      deviceId: state.deviceId,
    });
  }

  cleanupSession(sessionId) {
    if (!sessionId) return;
    for (const up of Array.from(this.activeUploads.values())) {
      if (up.sessionId === sessionId) {
        this._abortUpload(up, 'session_ended');
      }
    }
    for (const [id, down] of Array.from(this.activeDownloads.entries())) {
      if (down.sessionId === sessionId) {
        this.activeDownloads.delete(id);
      }
    }
  }

  getSummary() {
    return {
      transferDir: this.transferDir,
      maxFileBytes: this.maxFileBytes,
      activeUploadCount: this.activeUploads.size,
      activeDownloadCount: this.activeDownloads.size,
      recentHistory: this.history.slice(0, 10),
    };
  }
}
