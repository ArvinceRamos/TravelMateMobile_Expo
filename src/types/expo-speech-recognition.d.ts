declare module 'expo-speech-recognition' {
  export type SpeechRecognitionPermissionResponse = {
    status?: string;
    granted?: boolean;
    canAskAgain?: boolean;
    expires?: string;
    restricted?: boolean;
  };

  export type SpeechRecognitionResult = {
    transcript?: string;
    isFinal?: boolean;
  };

  export type SpeechRecognitionResultEvent = {
    results?: SpeechRecognitionResult[];
    isFinal?: boolean;
  };

  export type SpeechRecognitionErrorEvent = {
    error?: string;
    message?: string;
    code?: string | number;
  };

  export type SpeechRecognitionOptions = {
    lang?: string;
    interimResults?: boolean;
    continuous?: boolean;
    maxAlternatives?: number;
    requiresOnDeviceRecognition?: boolean;
    androidRecognitionServicePackage?: string;
    androidIntentOptions?: Record<string, string | number | boolean>;
  };

  export const ExpoSpeechRecognitionModule: {
    start: (options?: SpeechRecognitionOptions) => void;
    stop: () => void;
    abort: () => void;
    requestPermissionsAsync: () => Promise<SpeechRecognitionPermissionResponse>;
    getPermissionsAsync: () => Promise<SpeechRecognitionPermissionResponse>;
    isRecognitionAvailable: () => boolean;
    addListener: (
      eventName: 'start' | 'end' | 'result' | 'error' | 'nomatch',
      listener:
        | ((event: SpeechRecognitionResultEvent) => void)
        | ((event: SpeechRecognitionErrorEvent) => void)
        | (() => void),
    ) => { remove: () => void };
  };
}