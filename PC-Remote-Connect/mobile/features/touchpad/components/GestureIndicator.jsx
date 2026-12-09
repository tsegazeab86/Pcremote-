import React from 'react';
import { Text, View } from 'react-native';
import { Activity, AlertCircle } from 'lucide-react-native';
import { useTheme } from '../../../hooks/useTheme';
import { useTranslation } from '../../../hooks/useTranslation';

export function GestureIndicator({ lastGestureEvent, lastCommandResult, isConnected }) {
  const { theme } = useTheme();
  const { t } = useTranslation();

  const gestureLabel = lastGestureEvent?.gestureKey
    ? t(lastGestureEvent.gestureKey)
    : t('touchpad.gestures.move');

  const statusText = isConnected
    ? lastCommandResult?.delivered
      ? t('status.CONNECTED')
      : t('touchpad.unsupported')
    : t('touchpad.commandBlockedLabel');

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: theme.radius.md,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.border,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
        <Activity size={14} color={theme.colors.primary} />
        <Text style={[theme.typography.caption, { color: theme.colors.mainText }]} numberOfLines={1}>
          {`${t('touchpad.localGestureLabel')}: ${gestureLabel}`}
        </Text>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        {!isConnected ? <AlertCircle size={13} color={theme.colors.warning} /> : null}
        <Text
          style={[
            theme.typography.caption,
            { color: isConnected ? theme.colors.success : theme.colors.warning },
          ]}
          numberOfLines={1}
        >
          {statusText}
        </Text>
      </View>
    </View>
  );
}
