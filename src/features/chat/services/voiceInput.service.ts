import { Platform } from 'react-native';
import {
  ExpoSpeechRecognitionModule,
  type SpeechRecognitionOptions,
} from 'expo-speech-recognition';

export type VoicePermissionState =
  | 'granted'
  | 'denied'
  | 'undetermined'
  | 'unsupported'
  | 'unknown';

export type VoiceRecognitionStatus =
  | 'idle'
  | 'requesting_permission'
  | 'listening'
  | 'processing'
  | 'denied'
  | 'unsupported'
  | 'error';

export const EXPO_GO_VOICE_INPUT_MESSAGE =
  'Native voice input needs a development build. Expo Go does not include the speech recognition native module.';

function normalizePermissionStatus(status: string | undefined): VoicePermissionState {
  if (status === 'granted') return 'granted';
  if (status === 'denied') return 'denied';
  if (status === 'undetermined') return 'undetermined';
  return 'unknown';
}

function hasRecognitionModule() {
  try {
    return typeof ExpoSpeechRecognitionModule?.isRecognitionAvailable === 'function';
  } catch {
    return false;
  }
}

export function isVoiceInputSupported() {
  if (!hasRecognitionModule()) {
    return false;
  }

  try {
    return ExpoSpeechRecognitionModule.isRecognitionAvailable();
  } catch {
    return false;
  }
}

export function getUnsupportedVoiceInputMessage() {
  if (!hasRecognitionModule()) {
    return EXPO_GO_VOICE_INPUT_MESSAGE;
  }

  if (Platform.OS === 'android') {
    return 'Speech recognition is unavailable on this device. Check that a speech service such as Google is installed and enabled.';
  }

  return 'Speech recognition is unavailable on this device.';
}

export async function getVoicePermissionState(): Promise<VoicePermissionState> {
  if (!hasRecognitionModule()) {
    return 'unsupported';
  }

  try {
    const result = await ExpoSpeechRecognitionModule.getPermissionsAsync();
    return normalizePermissionStatus(result?.status);
  } catch {
    return 'unknown';
  }
}

export async function requestVoicePermission(): Promise<{
  granted: boolean;
  status: VoicePermissionState;
  canAskAgain: boolean;
}> {
  if (!hasRecognitionModule()) {
    return {
      granted: false,
      status: 'unsupported',
      canAskAgain: false,
    };
  }

  const result = await ExpoSpeechRecognitionModule.requestPermissionsAsync();

  return {
    granted: Boolean(result?.granted),
    status: normalizePermissionStatus(result?.status),
    canAskAgain: Boolean(result?.canAskAgain),
  };
}

export function startVoiceRecognition(opts: { continuous?: boolean } = {}) {
  const options: SpeechRecognitionOptions = {
    interimResults: true,
    continuous: opts.continuous === true,
    maxAlternatives: 1,
  };

  if (Platform.OS === 'ios') {
    options.lang = 'en-PH';
  }

  if (Platform.OS === 'android') {
    options.androidIntentOptions = {
      EXTRA_LANGUAGE_MODEL: 'free_form',
      EXTRA_PARTIAL_RESULTS: true,
    };
  }

  ExpoSpeechRecognitionModule.start(options);
}

export function stopVoiceRecognition() {
  try {
    ExpoSpeechRecognitionModule.stop();
  } catch {
    // ignore stop race conditions
  }
}

export function abortVoiceRecognition() {
  try {
    ExpoSpeechRecognitionModule.abort();
  } catch {
    // ignore abort race conditions
  }
}

export function mapVoiceErrorToMessage(error: string | undefined, fallback?: string | null) {
  switch (error) {
    case 'not-allowed':
      return 'Microphone permission is blocked. Enable microphone and speech recognition in your device settings.';
    case 'service-not-allowed':
      return 'Speech recognition is turned off for this device. Enable dictation or the system speech service, then try again.';
    case 'audio-capture':
      return 'TravelMate AI could not access the microphone.';
    case 'network':
      return 'Speech recognition needs a stable network right now. Try again in a better connection.';
    case 'no-speech':
      return 'No speech was detected. Try again and speak a little closer to the microphone.';
    case 'language-not-supported':
      return 'This device does not support the selected speech recognition language.';
    case 'aborted':
      return 'Voice input was stopped.';
    default:
      return String(fallback || '').trim() || 'Voice input failed. Please try again.';
  }
}