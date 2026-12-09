import React from 'react';
import { useTranslation } from '../../../hooks/useTranslation';
import {
  ScreenContainer,
  Toast,
  ConfirmationDialog,
} from '../../../components';
import { useDashboard } from '../hooks/useDashboard';
import { DashboardHeader } from '../components/DashboardHeader';
import { MainConnectionCard } from '../components/MainConnectionCard';
import { ConnectionMethodSelector } from '../components/ConnectionMethodSelector';
import { QuickActionsGrid } from '../components/QuickActionsGrid';
import { PCInfoSection } from '../components/PCInfoSection';
import { SystemMonitoringGrid } from '../components/SystemMonitoringGrid';
import { RecentConnectionsSection } from '../components/RecentConnectionsSection';
import { SecurityStatusCard } from '../components/SecurityStatusCard';
import { FindPCModal } from '../components/FindPCModal';

export function HomeDashboardScreen() {
  const { t } = useTranslation();
  const dashboard = useDashboard();

  return (
    <ScreenContainer>
      <Toast
        visible={Boolean(dashboard.toastMessage)}
        message={dashboard.toastMessage}
        onDismiss={() => dashboard.setToastMessage('')}
      />

      <DashboardHeader onOpenSettings={dashboard.openSettings} />

      <MainConnectionCard
        connectionStatus={dashboard.connectionStatus}
        pcInfo={dashboard.pcInfo}
        activeTransport={dashboard.activeTransport}
        preferredTransport={dashboard.preferredTransport}
        transportStatuses={dashboard.transportStatuses}
        connectionQuality={dashboard.connectionQuality}
        durationLabel={dashboard.durationLabel}
        isRequestingConnection={dashboard.isRequestingConnection}
        lastError={dashboard.lastError}
        onConnect={dashboard.handleConnect}
        onDisconnect={dashboard.handleDisconnect}
        onSwitchTransport={dashboard.handleSwitchTransport}
        onFindPC={() => dashboard.setFindModalVisible(true)}
        onPairQR={dashboard.openPairScreen}
        onClearError={dashboard.clearError}
      />

      <ConnectionMethodSelector
        preferredTransport={dashboard.preferredTransport}
        activeTransport={dashboard.activeTransport}
        isConnected={dashboard.isConnected}
        transportStatuses={dashboard.transportStatuses}
        bluetoothCapabilities={dashboard.bluetoothCapabilities}
        onSelectTransport={dashboard.handleSelectTransport}
        onRequestBluetoothPermissions={dashboard.handleRequestBluetoothPermissions}
      />

      <QuickActionsGrid
        isConnected={dashboard.isConnected}
        onQuickAction={dashboard.handleQuickActionPress}
      />

      <PCInfoSection pcInfo={dashboard.pcInfo} />

      <SystemMonitoringGrid
        pcInfo={dashboard.pcInfo}
        connectionStatus={dashboard.connectionStatus}
      />

      <RecentConnectionsSection
        recentConnections={dashboard.recentConnections}
        onPairNewPC={dashboard.openPairScreen}
        onConnectSavedPC={dashboard.handleConnectSavedPC}
        onRemoveSavedPC={dashboard.removeTrustedPC}
      />

      <SecurityStatusCard securityStatus={dashboard.securityStatus} />

      <FindPCModal
        visible={dashboard.findModalVisible}
        onClose={() => dashboard.setFindModalVisible(false)}
        preferredTransport={dashboard.preferredTransport}
        isDiscovering={dashboard.isDiscovering}
        discoveredDevices={dashboard.discoveredDevices}
        transportStatuses={dashboard.transportStatuses}
        bluetoothCapabilities={dashboard.bluetoothCapabilities}
        manualHost={dashboard.manualHost}
        onChangeManualHost={dashboard.setManualHost}
        manualPort={dashboard.manualPort}
        onChangeManualPort={dashboard.setManualPort}
        manualErrors={dashboard.manualErrors}
        onScan={dashboard.handleScan}
        onCancelScan={dashboard.handleCancelScan}
        onRequestBluetoothPermissions={dashboard.handleRequestBluetoothPermissions}
        onSelectDiscoveredDevice={dashboard.handleSelectDiscoveredDevice}
        onOpenQRPairing={dashboard.openPairScreen}
        onManualConnect={dashboard.handleManualConnect}
      />

      <ConfirmationDialog
        visible={Boolean(dashboard.pendingRoute)}
        title={t('dashboard.connectionRequiredTitle')}
        message={t('dashboard.connectionRequiredBody')}
        confirmLabel={t('dashboard.openPreviewAnyway')}
        cancelLabel={t('dashboard.findMyPc')}
        onConfirm={dashboard.confirmOpenPreviewRoute}
        onCancel={() => {
          dashboard.setPendingRoute(null);
          dashboard.setFindModalVisible(true);
        }}
      />
    </ScreenContainer>
  );
}
