import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

/**
 * Trigger tactile feedback safely when enabled and supported on the device.
 * @param {'light' | 'medium' | 'heavy' | 'selection' | 'success' | 'warning' | 'error'} type
 * @param {boolean} [enabled=true]
 */
export async function triggerHaptic(type = 'light', enabled = true) {
  if (!enabled || Platform.OS === 'web') {
    return;
  }

  try {
    switch (type) {
      case 'selection':
        await Haptics.selectionAsync();
        break;
      case 'medium':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
      case 'heavy':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        break;
      case 'success':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
      case 'warning':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        break;
      case 'error':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        break;
      case 'light':
      default:
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
    }
  } catch {
    // Ignore haptic failures on devices without vibrator support
  }
}
