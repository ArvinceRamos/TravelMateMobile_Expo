import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import {
  abortVoiceRecognition,
  getUnsupportedVoiceInputMessage,
  getVoicePermissionState,
  isVoiceInputSupported,
  mapVoiceErrorToMessage,
  requestVoicePermission,
  startVoiceRecognition,
  stopVoiceRecognition,
  type VoicePermissionState,
  type VoiceRecognitionStatus,
} from '../services/voiceInput.service';

type SpeechRecognitionResultItem = {
  transcript?: string;
  isFinal?: boolean;
};

type SpeechRecognitionResultEvent = {
  results?: SpeechRecognitionResultItem[];
  isFinal?: boolean;
};

type SpeechRecognitionErrorEvent = {
  error?: string;
  message?: string;
};

function getTranscriptFromResults(event: SpeechRecognitionResultEvent) {
  const results = Array.isArray(event?.results) ? event.results : [];
  const finalTexts: string[] = [];
  const interimTexts: string[] = [];

  for (const result of results) {
    const transcript = String(result?.transcript || '').trim();
    if (!transcript) continue;

    if (result?.isFinal) {
      finalTexts.push(transcript);
    } else {
      interimTexts.push(transcript);
    }
  }

  if (!finalTexts.length && event?.isFinal && interimTexts.length) {
    finalTexts.push(interimTexts.join(' ').trim());
    interimTexts.length = 0;
  }

  return {
    finalText: finalTexts.join(' ').trim(),
    interimText: interimTexts.join(' ').trim(),
  };
}

export function useVoiceInput({
  onFinalText,
  onInterimText,
  continuous = false,
}: {
  onFinalText: (text: string) => void;
  onInterimText?: (text: string) => void;
  continuous?: boolean;
}) {
  const supported = useMemo(() => isVoiceInputSupported(), []);
  const onFinalTextRef = useRef(onFinalText);
  const onInterimTextRef = useRef(onInterimText);
  const continuousRef = useRef(continuous);
  const userStoppedRef = useRef(false);
  const unmountingRef = useRef(false);

  const [permissionState, setPermissionState] = useState<VoicePermissionState>(
    supported ? 'undetermined' : 'unsupported',
  );
  const [status, setStatus] = useState<VoiceRecognitionStatus>(
    supported ? 'idle' : 'unsupported',
  );
  const [interimText, setInterimText] = useState('');
  const [error, setError] = useState<string | null>(
    supported ? null : getUnsupportedVoiceInputMessage(),
  );

  useEffect(() => {
    onFinalTextRef.current = onFinalText;
  }, [onFinalText]);

  useEffect(() => {
    onInterimTextRef.current = onInterimText;
  }, [onInterimText]);

  useEffect(() => {
    continuousRef.current = continuous;
  }, [continuous]);

  useEffect(() => {
    let cancelled = false;

    if (!supported) {
      setPermissionState('unsupported');
      setStatus('unsupported');
      setError(getUnsupportedVoiceInputMessage());
      return undefined;
    }

    void getVoicePermissionState().then((nextState) => {
      if (cancelled) return;
      setPermissionState(nextState);
      if (nextState === 'denied') {
        setStatus('denied');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [supported]);

  useEffect(() => {
    if (!supported) return undefined;

    unmountingRef.current = false;

    const subscriptions: Array<{ remove: () => void }> = [];

    subscriptions.push(
      ExpoSpeechRecognitionModule.addListener('start', () => {
        userStoppedRef.current = false;
        setStatus('listening');
        setError(null);
      }),
    );

    subscriptions.push(
      ExpoSpeechRecognitionModule.addListener('end', () => {
        if (unmountingRef.current) return;
        userStoppedRef.current = false;
        setStatus('idle');
        setInterimText('');
      }),
    );

    subscriptions.push(
      ExpoSpeechRecognitionModule.addListener('result', (event: SpeechRecognitionResultEvent) => {
        const { finalText, interimText: nextInterimText } = getTranscriptFromResults(event);

        if (nextInterimText) {
          setInterimText(nextInterimText);
          setStatus('listening');
          onInterimTextRef.current?.(nextInterimText);
        }

        if (finalText) {
          setInterimText('');
          setStatus('processing');
          onFinalTextRef.current(finalText);
        }
      }),
    );

    subscriptions.push(
      ExpoSpeechRecognitionModule.addListener('error', (event: SpeechRecognitionErrorEvent) => {
        if (unmountingRef.current) return;

        if (event?.error === 'aborted' && userStoppedRef.current) {
          userStoppedRef.current = false;
          setError(null);
          setInterimText('');
          setStatus('idle');
          return;
        }

        userStoppedRef.current = false;
        const message = mapVoiceErrorToMessage(event?.error, event?.message || null);
        setError(message);
        setInterimText('');
        setStatus(event?.error === 'not-allowed' ? 'denied' : 'error');
      }),
    );

    subscriptions.push(
      ExpoSpeechRecognitionModule.addListener('nomatch', () => {
        userStoppedRef.current = false;
        setInterimText('');
        setStatus('idle');
        setError('I could not catch that. Try again and speak a bit more clearly.');
      }),
    );

    return () => {
      unmountingRef.current = true;
      userStoppedRef.current = true;

      for (const subscription of subscriptions) {
        subscription.remove();
      }

      abortVoiceRecognition();
    };
  }, [supported]);

  const start = useCallback(async () => {
    if (!supported) {
      setStatus('unsupported');
      setError(getUnsupportedVoiceInputMessage());
      return;
    }

    userStoppedRef.current = false;
    setError(null);
    setInterimText('');
    setStatus('requesting_permission');

    try {
      const permission = await requestVoicePermission();
      setPermissionState(permission.status);

      if (!permission.granted) {
        setStatus(permission.status === 'denied' ? 'denied' : 'idle');
        setError(
          permission.status === 'denied'
            ? 'Microphone permission is blocked. Enable microphone and speech recognition in your device settings.'
            : 'Microphone permission is required before voice input can start.',
        );
        return;
      }

      startVoiceRecognition({ continuous: continuousRef.current });
    } catch (err) {
      setStatus('error');
      setError(err instanceof Error ? err.message : 'Voice input failed to start.');
    }
  }, [supported]);

  const stop = useCallback(() => {
    userStoppedRef.current = true;
    setStatus('processing');
    stopVoiceRecognition();
  }, []);

  const toggle = useCallback(async () => {
    if (status === 'listening' || status === 'processing') {
      stop();
      return;
    }

    await start();
  }, [start, status, stop]);

  const helperText = useMemo(() => {
    if (status === 'unsupported') {
      return getUnsupportedVoiceInputMessage();
    }

    if (status === 'requesting_permission') {
      return 'Checking microphone permission…';
    }

    if (status === 'listening') {
      return interimText ? interimText : 'Listening… tap the mic again when you are done.';
    }

    if (status === 'processing') {
      return 'Finishing transcription…';
    }

    if (status === 'denied') {
      return 'Microphone permission is blocked. Enable microphone access in device settings.';
    }

    if (error) {
      return error;
    }

    if (permissionState === 'granted') {
      return 'Tap the mic to dictate your travel question.';
    }

    return 'Tap the mic to allow microphone access and start voice input.';
  }, [error, interimText, permissionState, status]);

  return {
    supported,
    permissionState,
    status,
    interimText,
    error,
    helperText,
    listening: status === 'listening',
    busy: status === 'requesting_permission' || status === 'processing',
    start,
    stop,
    toggle,
  };
}