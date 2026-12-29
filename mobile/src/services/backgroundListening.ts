import {NativeEventEmitter, NativeModules, PermissionsAndroid, Platform} from 'react-native';
import {storage} from './storage';

const {ListeningModule} = NativeModules;

export interface ListeningEvent {
  type: 'status' | 'transcript' | 'partial' | 'detected' | 'error' | 'rms';
  data: string;
  detectedCount: number;
}

export interface ListeningStatus {
  running: boolean;
  lastTranscript: string;
  detectedCount: number;
}

const emitter = ListeningModule ? new NativeEventEmitter(ListeningModule) : null;

export const backgroundListening = {
  isSupported(): boolean {
    return Platform.OS === 'android' && Boolean(ListeningModule);
  },

  async ensurePermissions(): Promise<boolean> {
    if (Platform.OS !== 'android') {
      return false;
    }
    const perms = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
    if (Platform.Version >= 33) {
      perms.push(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    }
    const results = await PermissionsAndroid.requestMultiple(perms);
    return results[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] === PermissionsAndroid.RESULTS.GRANTED;
  },

  async start(lang = 'en-IN'): Promise<boolean> {
    if (!this.isSupported()) {
      return false;
    }
    const granted = await this.ensurePermissions();
    if (!granted) {
      throw new Error('Microphone permission is required for background listening.');
    }
    const apiUrl = await storage.getApiUrl();
    const token = (await storage.getToken()) || '';
    if (!token) {
      throw new Error('Please sign in first.');
    }
    return ListeningModule.start(apiUrl, token, lang);
  },

  async stop(): Promise<boolean> {
    if (!this.isSupported()) {
      return false;
    }
    return ListeningModule.stop();
  },

  async getStatus(): Promise<ListeningStatus> {
    if (!this.isSupported()) {
      return {running: false, lastTranscript: '', detectedCount: 0};
    }
    return ListeningModule.getStatus();
  },

  subscribe(handler: (ev: ListeningEvent) => void): () => void {
    if (!emitter) {
      return () => {};
    }
    const sub = emitter.addListener('AIListeningEvent', handler);
    return () => sub.remove();
  },
};
