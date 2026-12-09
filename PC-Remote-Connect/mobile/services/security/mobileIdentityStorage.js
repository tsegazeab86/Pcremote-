import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as ExpoCrypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { configureCryptoPRNG } from '@pc-remote-connect/shared';
import { createMobileIdentityManager } from './mobileCryptoCore.js';

// Wire hardware-backed CSPRNG for TweetNaCl on React Native / Expo Go
if (typeof ExpoCrypto.getRandomBytes === 'function') {
  configureCryptoPRNG((size) => ExpoCrypto.getRandomBytes(size));
}

const memoryFallback = new Map();

const runtimeSecretStorage = {
  async getItem(key) {
    if (Platform.OS === 'web') {
      return memoryFallback.has(key) ? memoryFallback.get(key) : null;
    }
    return SecureStore.getItemAsync(key);
  },
  async setItem(key, value) {
    if (Platform.OS === 'web') {
      memoryFallback.set(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  },
  async deleteItem(key) {
    if (Platform.OS === 'web') {
      memoryFallback.delete(key);
      return;
    }
    await SecureStore.deleteItemAsync(key);
  },
};

const runtimePublicStorage = {
  async getItem(key) {
    return AsyncStorage.getItem(key);
  },
  async setItem(key, value) {
    await AsyncStorage.setItem(key, value);
  },
  async deleteItem(key) {
    await AsyncStorage.removeItem(key);
  },
};

const deviceLabel =
  Constants.deviceName || (Platform.OS === 'android' ? 'Android Phone' : 'Mobile Client');

export const mobileIdentityManager = createMobileIdentityManager({
  secretStorage: runtimeSecretStorage,
  publicStorage: runtimePublicStorage,
  deviceName: deviceLabel,
});
