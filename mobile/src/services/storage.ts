import AsyncStorage from '@react-native-async-storage/async-storage';

const KEYS = {
  TOKEN: '@ai_reminder/token',
  API_URL: '@ai_reminder/api_url',
};

// Default localhost works instantly over USB with `adb reverse tcp:8000 tcp:8000`.
// For Android Emulator use http://10.0.2.2:8000, or your PC's Wi-Fi IP for wireless.
export const DEFAULT_API_URL = 'http://127.0.0.1:8000';

export const storage = {
  async getToken(): Promise<string | null> {
    return AsyncStorage.getItem(KEYS.TOKEN);
  },
  async setToken(token: string | null): Promise<void> {
    if (token) {
      await AsyncStorage.setItem(KEYS.TOKEN, token);
    } else {
      await AsyncStorage.removeItem(KEYS.TOKEN);
    }
  },
  async getApiUrl(): Promise<string> {
    const saved = await AsyncStorage.getItem(KEYS.API_URL);
    return (saved || DEFAULT_API_URL).replace(/\/+$/, '');
  },
  async setApiUrl(url: string): Promise<void> {
    await AsyncStorage.setItem(KEYS.API_URL, url.trim().replace(/\/+$/, ''));
  },
};
