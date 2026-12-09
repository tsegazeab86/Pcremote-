import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Local non-secret preference storage adapter for Zustand persist.
 * Sensitive pairing secrets or session tokens must NEVER be stored here.
 */
export const preferencesStorage = {
  async getItem(name) {
    try {
      return await AsyncStorage.getItem(name);
    } catch {
      return null;
    }
  },
  async setItem(name, value) {
    try {
      await AsyncStorage.setItem(name, value);
    } catch {
      // Ignore storage write errors gracefully
    }
  },
  async removeItem(name) {
    try {
      await AsyncStorage.removeItem(name);
    } catch {
      // Ignore storage removal errors gracefully
    }
  },
};
