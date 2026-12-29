import {PermissionsAndroid, Platform} from 'react-native';

let VoiceMod: any = null;
let TtsMod: any = null;

try {
  VoiceMod = require('@react-native-voice/voice').default;
} catch {
  VoiceMod = null;
}

try {
  TtsMod = require('react-native-tts').default;
} catch {
  TtsMod = null;
}

export async function requestMicPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }
  try {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      {
        title: 'Microphone Permission',
        message: 'AI REMINDER needs microphone access during visible, consented conversation recording.',
        buttonPositive: 'Allow',
        buttonNegative: 'Cancel',
      },
    );
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

export const speechService = {
  sttAvailable: () => Boolean(VoiceMod),
  ttsAvailable: () => Boolean(TtsMod),

  async startListening(
    locale: string,
    onPartial: (text: string) => void,
    onFinal: (text: string) => void,
    onError: (msg: string) => void,
  ): Promise<boolean> {
    const allowed = await requestMicPermission();
    if (!allowed) {
      onError('Microphone permission denied. You can still type or paste transcripts.');
      return false;
    }
    if (!VoiceMod) {
      onError('Native voice module not linked. Use manual/paste input or rebuild Android app.');
      return false;
    }
    try {
      VoiceMod.onSpeechPartialResults = (e: any) => {
        if (e.value && e.value[0]) {
          onPartial(e.value[0]);
        }
      };
      VoiceMod.onSpeechResults = (e: any) => {
        if (e.value && e.value[0]) {
          onFinal(e.value[0]);
        }
      };
      VoiceMod.onSpeechError = (e: any) => {
        if (e.error?.message) {
          onError(e.error.message);
        }
      };
      await VoiceMod.start(locale);
      return true;
    } catch (err: any) {
      onError(err?.message || 'Unable to start speech recognition.');
      return false;
    }
  },

  async stopListening(): Promise<void> {
    if (!VoiceMod) {
      return;
    }
    try {
      await VoiceMod.stop();
      await VoiceMod.destroy();
      VoiceMod.removeAllListeners();
    } catch {}
  },

  async speak(text: string, lang = 'en-IN', rate = 0.5): Promise<void> {
    if (!TtsMod || !text) {
      return;
    }
    try {
      await TtsMod.setDefaultLanguage(lang);
      await TtsMod.setDefaultRate(Math.max(0.25, Math.min(1.0, rate * 0.5)));
      TtsMod.stop();
      TtsMod.speak(text);
    } catch {}
  },
};
