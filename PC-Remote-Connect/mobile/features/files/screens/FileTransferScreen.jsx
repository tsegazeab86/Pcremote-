import React, { useEffect } from 'react';
import { Text, View } from 'react-native';
import { CONNECTION_STATUS, TRANSPORT_TYPES } from '@pc-remote-connect/shared';
import { Download, FileText, RefreshCw, ShieldCheck, Upload, Wifi } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { useConnectionStore } from '../../../store/connectionStore';
import {
  AppHeader,
  ConnectionBadge,
  DangerButton,
  EmptyState,
  ErrorState,
  GlassCard,
  OutlineButton,
  PrimaryButton,
  ProgressBar,
  ScreenContainer,
  SectionHeader,
  SecondaryButton,
  StandardCard,
} from '../../../components';
import { useFileTransferStore } from '../store/fileTransferStore';
import { formatByteSize } from '../services/FileValidationService';

export function FileTransferScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const connectionStatus = useConnectionStore((s) => s.connectionStatus);
  const activeTransport = useConnectionStore((s) => s.activeTransport);

  const remoteFiles = useFileTransferStore((s) => s.remoteFiles);
  const history = useFileTransferStore((s) => s.history);
  const transferDir = useFileTransferStore((s) => s.transferDir);
  const maxFileBytes = useFileTransferStore((s) => s.maxFileBytes);
  const activeTransfer = useFileTransferStore((s) => s.activeTransfer);
  const isLoading = useFileTransferStore((s) => s.isLoading);
  const error = useFileTransferStore((s) => s.error);
  const lastSavedMessage = useFileTransferStore((s) => s.lastSavedMessage);

  const refreshAll = useFileTransferStore((s) => s.refreshAll);
  const uploadPickedFile = useFileTransferStore((s) => s.uploadPickedFile);
  const downloadFile = useFileTransferStore((s) => s.downloadFile);
  const cancelActiveTransfer = useFileTransferStore((s) => s.cancelActiveTransfer);

  const isConnected = connectionStatus === CONNECTION_STATUS.CONNECTED;
  const isWifi = activeTransport === TRANSPORT_TYPES.WIFI;
  const canTransfer = isConnected && isWifi;

  useEffect(() => {
    if (canTransfer) {
      refreshAll();
    }
  }, [canTransfer, refreshAll]);

  return (
    <ScreenContainer>
      <AppHeader
        showBack
        title={t('files.title')}
        subtitle={t('files.subtitle')}
        rightElement={<ConnectionBadge status={connectionStatus} />}
      />

      <GlassCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <ShieldCheck size={18} color={theme.colors.primary} />
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText, flex: 1 }]}>
            {`${t('files.sandboxNotice')} (${t('files.maxLimit')}: ${formatByteSize(maxFileBytes)})`}
          </Text>
        </View>
        {transferDir ? (
          <Text
            style={[theme.typography.caption, { color: theme.colors.secondaryText, marginTop: 6 }]}
            numberOfLines={1}
          >
            {`${t('files.pcFolder')}: ${transferDir}`}
          </Text>
        ) : null}
      </GlassCard>

      {!canTransfer ? (
        <ErrorState
          title={isConnected ? t('files.wifiRequiredTitle') : t('files.notConnectedTitle')}
          description={isConnected ? t('files.errors.wifiRequired') : t('files.errors.connectionRequired')}
        />
      ) : null}

      {error ? (
        <StandardCard style={{ borderColor: theme.colors.error }}>
          <Text style={[theme.typography.bodySmall, { color: theme.colors.error }]}>
            {error.startsWith('files.') ? t(error) : error}
          </Text>
        </StandardCard>
      ) : null}

      {lastSavedMessage ? (
        <StandardCard style={{ borderColor: theme.colors.success }}>
          <Text style={[theme.typography.bodySmall, { color: theme.colors.success }]}>
            {`${t('files.completedPrefix')}: ${lastSavedMessage}`}
          </Text>
        </StandardCard>
      ) : null}

      {activeTransfer ? (
        <StandardCard style={{ gap: 12 }}>
          <ProgressBar
            progress={(activeTransfer.progress || 0) * 100}
            label={`${activeTransfer.direction === 'upload' ? t('files.uploading') : t('files.downloading')}: ${activeTransfer.fileName}`}
          />
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
            {`${formatByteSize(activeTransfer.bytesTransferred)} / ${formatByteSize(activeTransfer.totalBytes)}`}
          </Text>
          <DangerButton label={t('files.cancelTransfer')} onPress={cancelActiveTransfer} size="sm" />
        </StandardCard>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <PrimaryButton
            label={t('files.uploadButton')}
            icon={<Upload size={18} color="#FFFFFF" />}
            disabled={!canTransfer || Boolean(activeTransfer)}
            onPress={uploadPickedFile}
          />
        </View>
        <SecondaryButton
          label={t('common.refresh')}
          icon={<RefreshCw size={18} color={theme.colors.mainText} />}
          disabled={!canTransfer || isLoading}
          onPress={refreshAll}
        />
      </View>

      <SectionHeader title={t('files.pcFilesTitle')} />
      {remoteFiles.length === 0 ? (
        <EmptyState
          icon={<Wifi size={24} color={theme.colors.secondaryText} />}
          title={t('files.emptyFilesTitle')}
          description={t('files.emptyFilesDesc')}
        />
      ) : (
        <View style={{ gap: 10 }}>
          {remoteFiles.map((file) => (
            <StandardCard key={file.fileName} style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <FileText size={20} color={theme.colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[theme.typography.body, { color: theme.colors.mainText }]} numberOfLines={1}>
                    {file.fileName}
                  </Text>
                  <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
                    {`${formatByteSize(file.size)} • ${new Date(file.modifiedAt).toLocaleString()}`}
                  </Text>
                </View>
                <OutlineButton
                  label={t('files.downloadButton')}
                  icon={<Download size={16} color={theme.colors.primary} />}
                  size="sm"
                  disabled={!canTransfer || Boolean(activeTransfer)}
                  onPress={() => downloadFile(file.fileName, true)}
                />
              </View>
            </StandardCard>
          ))}
        </View>
      )}

      <SectionHeader title={t('files.historyTitle')} />
      {history.length === 0 ? (
        <EmptyState
          title={t('files.emptyHistoryTitle')}
          description={t('files.emptyHistoryDesc')}
        />
      ) : (
        <StandardCard style={{ gap: 8 }}>
          {history.map((item) => (
            <View
              key={`${item.transferId}-${item.direction}`}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingVertical: 6,
                borderBottomWidth: 1,
                borderBottomColor: theme.colors.border,
              }}
            >
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={[theme.typography.bodySmall, { color: theme.colors.mainText }]} numberOfLines={1}>
                  {item.fileName}
                </Text>
                <Text style={[theme.typography.caption, { color: theme.colors.secondaryText }]}>
                  {`${item.direction.toUpperCase()} • ${formatByteSize(item.size)}`}
                </Text>
              </View>
              <Text
                style={[
                  theme.typography.caption,
                  {
                    color:
                      item.status === 'completed' ? theme.colors.success : theme.colors.warning,
                  },
                ]}
              >
                {item.status}
              </Text>
            </View>
          ))}
        </StandardCard>
      )}
    </ScreenContainer>
  );
}
