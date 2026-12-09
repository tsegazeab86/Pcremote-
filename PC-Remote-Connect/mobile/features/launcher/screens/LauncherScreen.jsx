import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CONNECTION_STATUS } from '@pc-remote-connect/shared';
import { AppWindow, Plus, RefreshCw, ShieldCheck, Star, Trash2 } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';
import { useConnectionStore } from '../../../store/connectionStore';
import {
  AppHeader,
  ConfirmationDialog,
  ConnectionBadge,
  EmptyState,
  ErrorState,
  GlassCard,
  Modal,
  OutlineButton,
  PrimaryButton,
  ScreenContainer,
  SearchInput,
  SectionHeader,
  SecondaryButton,
  StandardCard,
  TextInputField,
} from '../../../components';
import { useLauncherStore } from '../store/launcherStore';
import { defaultLauncherService } from '../services/LauncherService';

export function LauncherScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const connectionStatus = useConnectionStore((s) => s.connectionStatus);
  const isConnected = connectionStatus === CONNECTION_STATUS.CONNECTED;

  const apps = useLauncherStore((s) => s.apps);
  const favoriteIds = useLauncherStore((s) => s.favoriteIds);
  const recentIds = useLauncherStore((s) => s.recentIds);
  const searchQuery = useLauncherStore((s) => s.searchQuery);
  const isLoading = useLauncherStore((s) => s.isLoading);
  const error = useLauncherStore((s) => s.error);
  const statusMessage = useLauncherStore((s) => s.statusMessage);

  const setSearchQuery = useLauncherStore((s) => s.setSearchQuery);
  const toggleFavorite = useLauncherStore((s) => s.toggleFavorite);
  const refreshApps = useLauncherStore((s) => s.refreshApps);
  const launchApp = useLauncherStore((s) => s.launchApp);
  const addShortcut = useLauncherStore((s) => s.addShortcut);
  const removeShortcut = useLauncherStore((s) => s.removeShortcut);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [confirmShortcutOpen, setConfirmShortcutOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPath, setNewPath] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (isConnected) {
      refreshApps();
    }
  }, [isConnected, refreshApps]);

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return apps;
    return apps.filter(
      (app) =>
        app.name.toLowerCase().includes(q) ||
        app.executablePath.toLowerCase().includes(q)
    );
  }, [apps, searchQuery]);

  const favoriteApps = useMemo(
    () => apps.filter((a) => favoriteIds.includes(a.appId)),
    [apps, favoriteIds]
  );

  const recentApps = useMemo(
    () => recentIds.map((id) => apps.find((a) => a.appId === id)).filter(Boolean),
    [apps, recentIds]
  );

  const handleValidateNewShortcut = () => {
    const trimmedName = newName.trim();
    if (!trimmedName) {
      setFormError(t('launcher.errors.nameRequired'));
      return;
    }
    const check = defaultLauncherService.validateShortcutPath(newPath);
    if (!check.ok) {
      setFormError(check.reason || t('launcher.errors.invalidShortcutPath'));
      return;
    }
    setFormError('');
    setConfirmShortcutOpen(true);
  };

  const handleConfirmAddShortcut = async () => {
    setConfirmShortcutOpen(false);
    const res = await addShortcut({
      name: newName.trim(),
      executablePath: newPath.trim(),
      confirmExplicit: true,
    });
    if (res.ok) {
      setNewName('');
      setNewPath('');
      setAddModalOpen(false);
    }
  };

  return (
    <ScreenContainer>
      <AppHeader
        showBack
        title={t('launcher.title')}
        subtitle={t('launcher.subtitle')}
        rightElement={<ConnectionBadge status={connectionStatus} />}
      />

      <GlassCard>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <ShieldCheck size={18} color={theme.colors.primary} />
          <Text style={[theme.typography.caption, { color: theme.colors.secondaryText, flex: 1 }]}>
            {t('launcher.allowlistNotice')}
          </Text>
        </View>
      </GlassCard>

      {!isConnected ? (
        <ErrorState
          title={t('launcher.notConnectedTitle')}
          description={t('launcher.notConnectedDesc')}
        />
      ) : null}

      {error ? (
        <StandardCard style={{ borderColor: theme.colors.error }}>
          <Text style={[theme.typography.bodySmall, { color: theme.colors.error }]}>
            {error.startsWith('launcher.') ? t(error) : error}
          </Text>
        </StandardCard>
      ) : null}

      {statusMessage ? (
        <StandardCard style={{ borderColor: theme.colors.success }}>
          <Text style={[theme.typography.bodySmall, { color: theme.colors.success }]}>
            {statusMessage}
          </Text>
        </StandardCard>
      ) : null}

      <SearchInput value={searchQuery} onChangeText={setSearchQuery} />

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <PrimaryButton
            label={t('launcher.addShortcut')}
            icon={<Plus size={18} color="#FFFFFF" />}
            disabled={!isConnected}
            onPress={() => setAddModalOpen(true)}
          />
        </View>
        <SecondaryButton
          label={t('common.refresh')}
          icon={<RefreshCw size={18} color={theme.colors.mainText} />}
          disabled={!isConnected || isLoading}
          onPress={refreshApps}
        />
      </View>

      {favoriteApps.length > 0 ? (
        <>
          <SectionHeader title={t('launcher.favoritesTitle')} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {favoriteApps.map((app) => (
              <OutlineButton
                key={`fav-${app.appId}`}
                label={app.name}
                size="sm"
                disabled={!isConnected}
                onPress={() => launchApp(app.appId)}
              />
            ))}
          </View>
        </>
      ) : null}

      {recentApps.length > 0 ? (
        <>
          <SectionHeader title={t('launcher.recentsTitle')} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {recentApps.map((app) => (
              <SecondaryButton
                key={`rec-${app.appId}`}
                label={app.name}
                size="sm"
                disabled={!isConnected}
                onPress={() => launchApp(app.appId)}
              />
            ))}
          </View>
        </>
      ) : null}

      <SectionHeader title={t('launcher.allAppsTitle')} />
      {filteredApps.length === 0 ? (
        <EmptyState
          title={t('launcher.emptyTitle')}
          description={t('launcher.emptyDesc')}
        />
      ) : (
        <View style={{ gap: 10 }}>
          {filteredApps.map((app) => {
            const isFav = favoriteIds.includes(app.appId);
            return (
              <StandardCard key={app.appId} style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <AppWindow size={20} color={theme.colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[theme.typography.body, { color: theme.colors.mainText }]}>
                      {app.name}
                    </Text>
                    <Text
                      style={[theme.typography.caption, { color: theme.colors.secondaryText }]}
                      numberOfLines={1}
                    >
                      {app.executablePath}
                    </Text>
                  </View>

                  <Pressable
                    onPress={() => toggleFavorite(app.appId)}
                    hitSlop={8}
                    accessibilityLabel={t('launcher.toggleFavorite')}
                  >
                    <Star
                      size={20}
                      color={isFav ? theme.colors.warning : theme.colors.secondaryText}
                      fill={isFav ? theme.colors.warning : 'transparent'}
                    />
                  </Pressable>

                  {app.isCustom ? (
                    <Pressable
                      onPress={() => removeShortcut(app.appId)}
                      hitSlop={8}
                      accessibilityLabel={t('common.delete')}
                    >
                      <Trash2 size={18} color={theme.colors.error} />
                    </Pressable>
                  ) : null}

                  <PrimaryButton
                    label={t('launcher.launch')}
                    size="sm"
                    disabled={!isConnected}
                    onPress={() => launchApp(app.appId)}
                  />
                </View>
              </StandardCard>
            );
          })}
        </View>
      )}

      <Modal
        visible={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title={t('launcher.addShortcut')}
        footer={
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
            <SecondaryButton label={t('common.cancel')} onPress={() => setAddModalOpen(false)} size="sm" />
            <PrimaryButton label={t('common.confirm')} onPress={handleValidateNewShortcut} size="sm" />
          </View>
        }
      >
        <View style={{ gap: 12 }}>
          <TextInputField
            label={t('launcher.shortcutNameLabel')}
            placeholder="VS Code"
            value={newName}
            onChangeText={setNewName}
          />
          <TextInputField
            label={t('launcher.shortcutPathLabel')}
            placeholder="C:\Users\Owner\AppData\Local\Programs\Microsoft VS Code\Code.exe"
            value={newPath}
            onChangeText={setNewPath}
            autoCapitalize="none"
            helperText={t('launcher.shortcutPathHelp')}
            error={formError}
          />
        </View>
      </Modal>

      <ConfirmationDialog
        visible={confirmShortcutOpen}
        title={t('launcher.confirmAddTitle')}
        message={`${t('launcher.confirmAddMessage')} ${newPath.trim()}`}
        confirmLabel={t('common.confirm')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setConfirmShortcutOpen(false)}
        onConfirm={handleConfirmAddShortcut}
      />
    </ScreenContainer>
  );
}
