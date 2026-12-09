import { preferencesStorage } from '../../../services/storage';
import {
  DEFAULT_TOUCHPAD_PREFERENCES,
  createTouchpadStore,
} from './touchpadPreferencesCore';

export { DEFAULT_TOUCHPAD_PREFERENCES, createTouchpadStore };
export const useTouchpadStore = createTouchpadStore(preferencesStorage);
