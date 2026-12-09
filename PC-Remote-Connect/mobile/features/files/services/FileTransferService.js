import {
  DEFAULT_MAX_FILE_BYTES,
  ERROR_CODES,
  FILE_COMMAND_TYPES,
  PROTOCOL_VERSION,
} from '@pc-remote-connect/shared';
import { defaultConnectionManager } from '../../../services/connection/ConnectionManager.js';
import {
  decodeBase64ToUint8Array,
  encodeUint8ArrayToBase64,
  splitBase64IntoChunks,
  validateClientUploadCandidate,
} from './FileValidationService.js';

function loadDocumentPicker() {
  try {
    // eslint-disable-next-line global-require
    return require('expo-document-picker');
  } catch {
    return null;
  }
}

function loadFileSystem() {
  try {
    // eslint-disable-next-line global-require
    return require('expo-file-system');
  } catch {
    return null;
  }
}

function loadSharing() {
  try {
    // eslint-disable-next-line global-require
    return require('expo-sharing');
  } catch {
    return null;
  }
}

export function createFileTransferService(
  connectionManager = defaultConnectionManager,
  adapters = {}
) {
  const getPicker = () => adapters.documentPicker || loadDocumentPicker();
  const getFileSystem = () => adapters.fileSystem || loadFileSystem();
  const getSharing = () => adapters.sharing || loadSharing();
  let activeCancelledTransferId = null;

  async function listRemoteFiles() {
    const res = await connectionManager.sendFileCommand({
      version: PROTOCOL_VERSION,
      type: FILE_COMMAND_TYPES.LIST,
      payload: {},
    });
    if (!res.ok) return res;
    return {
      ok: true,
      files: res.transferData?.files || [],
      transferDir: res.transferData?.transferDir || null,
      maxFileBytes: res.transferData?.maxFileBytes || DEFAULT_MAX_FILE_BYTES,
    };
  }

  async function getTransferHistory() {
    const res = await connectionManager.sendFileCommand({
      version: PROTOCOL_VERSION,
      type: FILE_COMMAND_TYPES.HISTORY,
      payload: {},
    });
    if (!res.ok) return res;
    return {
      ok: true,
      history: res.transferData?.history || [],
    };
  }

  async function pickLocalFile() {
    const picker = getPicker();
    if (!picker?.getDocumentAsync) {
      return { ok: false, canceled: true };
    }
    const picked = await picker.getDocumentAsync({
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (picked.canceled || !picked.assets?.[0]) {
      return { ok: false, canceled: true };
    }
    const asset = picked.assets[0];
    return {
      ok: true,
      asset,
    };
  }

  async function uploadAsset(asset, { maxFileBytes = DEFAULT_MAX_FILE_BYTES, onProgress } = {}) {
    activeCancelledTransferId = null;

    let size = asset.size;
    let base64Content = asset.base64 || null;

    if (!base64Content && asset.uri) {
      const fsMod = getFileSystem();
      if (fsMod?.readAsStringAsync) {
        base64Content = await fsMod.readAsStringAsync(asset.uri, {
          encoding: fsMod.EncodingType?.Base64 || 'base64',
        });
      }
    }

    const rawBytes = base64Content ? decodeBase64ToUint8Array(base64Content) : new Uint8Array(0);
    if (typeof size !== 'number' || size <= 0) {
      size = rawBytes.byteLength;
    }

    const validation = validateClientUploadCandidate({
      fileName: asset.name,
      size,
      maxFileBytes,
    });
    if (!validation.ok) {
      return validation;
    }

    const initRes = await connectionManager.sendFileCommand({
      version: PROTOCOL_VERSION,
      type: FILE_COMMAND_TYPES.UPLOAD_INIT,
      payload: {
        fileName: validation.fileName,
        size,
        mimeType: asset.mimeType || 'application/octet-stream',
      },
    });
    if (!initRes.ok) {
      return initRes;
    }

    const transferId = initRes.transferData.transferId;
    const chunks = size === 0 ? [] : splitBase64IntoChunks(base64Content);

    onProgress?.({
      transferId,
      direction: 'upload',
      fileName: validation.fileName,
      bytesTransferred: 0,
      totalBytes: size,
      progress: size === 0 ? 1 : 0,
    });

    for (let i = 0; i < chunks.length; i += 1) {
      if (activeCancelledTransferId === transferId) {
        return {
          ok: false,
          code: ERROR_CODES.TRANSFER_CANCELLED,
          messageKey: 'files.errors.cancelled',
        };
      }

      const chunkRes = await connectionManager.sendFileCommand({
        version: PROTOCOL_VERSION,
        type: FILE_COMMAND_TYPES.UPLOAD_CHUNK,
        payload: {
          transferId,
          index: i,
          dataBase64: chunks[i],
        },
      });
      if (!chunkRes.ok) {
        await connectionManager.sendFileCommand({
          version: PROTOCOL_VERSION,
          type: FILE_COMMAND_TYPES.CANCEL,
          payload: { transferId },
        });
        return chunkRes;
      }

      const receivedBytes = chunkRes.transferData?.receivedBytes ?? 0;
      onProgress?.({
        transferId,
        direction: 'upload',
        fileName: validation.fileName,
        bytesTransferred: receivedBytes,
        totalBytes: size,
        progress: size > 0 ? Math.min(1, receivedBytes / size) : 1,
      });
    }

    const completeRes = await connectionManager.sendFileCommand({
      version: PROTOCOL_VERSION,
      type: FILE_COMMAND_TYPES.UPLOAD_COMPLETE,
      payload: { transferId },
    });
    return completeRes;
  }

  async function downloadRemoteFile(fileName, { onProgress, shareAfterSave = false } = {}) {
    activeCancelledTransferId = null;

    const initRes = await connectionManager.sendFileCommand({
      version: PROTOCOL_VERSION,
      type: FILE_COMMAND_TYPES.DOWNLOAD_INIT,
      payload: { fileName },
    });
    if (!initRes.ok) {
      return initRes;
    }

    const { transferId, size, totalChunks } = initRes.transferData;
    const byteChunks = [];
    let bytesTransferred = 0;

    onProgress?.({
      transferId,
      direction: 'download',
      fileName,
      bytesTransferred: 0,
      totalBytes: size,
      progress: size === 0 ? 1 : 0,
    });

    for (let i = 0; i < totalChunks; i += 1) {
      if (activeCancelledTransferId === transferId) {
        return {
          ok: false,
          code: ERROR_CODES.TRANSFER_CANCELLED,
          messageKey: 'files.errors.cancelled',
        };
      }

      const chunkRes = await connectionManager.sendFileCommand({
        version: PROTOCOL_VERSION,
        type: FILE_COMMAND_TYPES.DOWNLOAD_CHUNK,
        payload: { transferId, index: i },
      });
      if (!chunkRes.ok) {
        return chunkRes;
      }

      const decoded = decodeBase64ToUint8Array(chunkRes.transferData?.dataBase64 || '');
      byteChunks.push(decoded);
      bytesTransferred += decoded.byteLength;

      onProgress?.({
        transferId,
        direction: 'download',
        fileName,
        bytesTransferred,
        totalBytes: size,
        progress: size > 0 ? Math.min(1, bytesTransferred / size) : 1,
      });
    }

    const combined = new Uint8Array(bytesTransferred);
    let offset = 0;
    for (const part of byteChunks) {
      combined.set(part, offset);
      offset += part.byteLength;
    }
    const finalBase64 = encodeUint8ArrayToBase64(combined);

    const fsMod = getFileSystem();
    const sharingMod = getSharing();
    let localUri = null;
    if (fsMod?.documentDirectory && fsMod?.writeAsStringAsync) {
      localUri = `${fsMod.documentDirectory}${fileName}`;
      await fsMod.writeAsStringAsync(localUri, finalBase64, {
        encoding: fsMod.EncodingType?.Base64 || 'base64',
      });
      if (shareAfterSave && sharingMod?.isAvailableAsync && (await sharingMod.isAvailableAsync())) {
        await sharingMod.shareAsync(localUri);
      }
    }

    return {
      ok: true,
      transferId,
      fileName,
      size: bytesTransferred,
      localUri,
      base64: localUri ? undefined : finalBase64,
    };
  }

  async function cancelTransfer(transferId) {
    if (!transferId) return { ok: false };
    activeCancelledTransferId = transferId;
    return connectionManager.sendFileCommand({
      version: PROTOCOL_VERSION,
      type: FILE_COMMAND_TYPES.CANCEL,
      payload: { transferId },
    });
  }

  return {
    listRemoteFiles,
    getTransferHistory,
    pickLocalFile,
    uploadAsset,
    downloadRemoteFile,
    cancelTransfer,
  };
}

export const defaultFileTransferService = createFileTransferService();
