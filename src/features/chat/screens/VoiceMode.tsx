import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVoiceInput } from '../hooks/useVoiceInput';

let SpeechModule: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  SpeechModule = require('expo-speech');
} catch {}

const SILENCE_MS = 1200;

type MobileChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
};

type VoiceModeProps = {
  visible: boolean;
  onClose: () => void;
  onSendVoice: (prompt: string) => Promise<void>;
  messages: MobileChatMessage[];
  sending: boolean;
};

function plainTextForSpeech(raw: string): string {
  return String(raw || '')
    .replace(/<<<MAP_STOPS_JSON>>>[\s\S]*?<<<END_MAP_STOPS_JSON>>>/g, '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`]+`/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[•▪●]/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

function speakText(text: string, onEnd: () => void) {
  if (!SpeechModule?.speak) {
    onEnd();
    return;
  }
  try {
    SpeechModule.stop?.();
  } catch {}
  try {
    SpeechModule.speak(text, {
      language: 'en-US',
      rate: 1.0,
      pitch: 1.0,
      onDone: onEnd,
      onStopped: onEnd,
      onError: onEnd,
    });
  } catch {
    onEnd();
  }
}

function stopSpeaking() {
  try {
    SpeechModule?.stop?.();
  } catch {}
}

type Status = 'idle' | 'listening' | 'thinking' | 'speaking';

export default function VoiceMode({
  visible,
  onClose,
  onSendVoice,
  messages,
  sending,
}: VoiceModeProps) {
  const insets = useSafeAreaInsets();

  const [status, setStatus] = useState<Status>('idle');
  const [lastUser, setLastUser] = useState('');
  const [interimUser, setInterimUser] = useState('');
  const [lastAssistant, setLastAssistant] = useState('');
  const [errorText, setErrorText] = useState('');

  const bufferRef = useRef('');
  const interimRef = useRef('');
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finalizingRef = useRef(false);
  const baselineIndexRef = useRef(-1);
  const mountedRef = useRef(false);
  const finalizeTurnRef = useRef<(() => Promise<void>) | null>(null);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const handleFinalText = useCallback(
    (text: string) => {
      if (finalizingRef.current) return;
      const clean = String(text || '').trim();
      if (!clean) return;
      bufferRef.current = bufferRef.current ? `${bufferRef.current} ${clean}` : clean;
      interimRef.current = '';
      setInterimUser('');
      setLastUser(bufferRef.current);
      clearSilenceTimer();
      silenceTimerRef.current = setTimeout(() => {
        void finalizeTurnRef.current?.();
      }, SILENCE_MS);
    },
    [clearSilenceTimer],
  );

  const handleInterimText = useCallback(
    (text: string) => {
      if (finalizingRef.current) return;
      const interim = String(text || '').trim();
      interimRef.current = interim;
      setInterimUser(interim);
      clearSilenceTimer();
      if (interim) {
        silenceTimerRef.current = setTimeout(() => {
          void finalizeTurnRef.current?.();
        }, SILENCE_MS);
      }
    },
    [clearSilenceTimer],
  );

  const {
    supported: voiceSupported,
    start: startVoice,
    stop: stopVoice,
  } = useVoiceInput({
    continuous: true,
    onFinalText: handleFinalText,
    onInterimText: handleInterimText,
  });

  const finalizeTurn = useCallback(async () => {
    clearSilenceTimer();
    const buffered = bufferRef.current.trim();
    const text = buffered || interimRef.current.trim();
    bufferRef.current = '';
    interimRef.current = '';
    setInterimUser('');
    if (!text) {
      setStatus('idle');
      return;
    }
    finalizingRef.current = true;
    setLastUser(text);
    setLastAssistant('');
    setStatus('thinking');
    try {
      stopVoice();
    } catch {}
    try {
      await onSendVoice(text);
    } catch {
      setErrorText('Something went wrong. Tap End to exit.');
      setStatus('idle');
    } finally {
      setTimeout(() => {
        finalizingRef.current = false;
      }, 250);
    }
  }, [clearSilenceTimer, onSendVoice, stopVoice]);

  useEffect(() => {
    finalizeTurnRef.current = finalizeTurn;
  }, [finalizeTurn]);

  useEffect(() => {
    if (!visible) {
      mountedRef.current = false;
      return;
    }
    baselineIndexRef.current = messages.length - 1;
    bufferRef.current = '';
    interimRef.current = '';
    finalizingRef.current = false;
    setStatus('idle');
    setErrorText('');
    setLastUser('');
    setInterimUser('');
    setLastAssistant('');
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, [visible]);

  useEffect(() => {
    if (visible) return;
    clearSilenceTimer();
    bufferRef.current = '';
    interimRef.current = '';
    finalizingRef.current = false;
    setInterimUser('');
    try {
      stopVoice();
    } catch {}
    stopSpeaking();
  }, [visible, clearSilenceTimer, stopVoice]);

  useEffect(() => {
    if (!visible) return;
    if (status !== 'idle') return;
    if (sending) return;
    const t = setTimeout(() => {
      if (!mountedRef.current || !visible || status !== 'idle' || sending) return;
      if (!voiceSupported) {
        setErrorText("Voice mode isn't supported on this device.");
        return;
      }
      setErrorText('');
      bufferRef.current = '';
      clearSilenceTimer();
      setStatus('listening');
      void startVoice();
    }, 400);
    return () => clearTimeout(t);
  }, [visible, status, sending, voiceSupported, startVoice, clearSilenceTimer]);

  useEffect(() => {
    if (!visible) return;
    if (status !== 'thinking') return;
    if (messages.length - 1 <= baselineIndexRef.current) return;

    let found: MobileChatMessage | null = null;
    for (let i = messages.length - 1; i > baselineIndexRef.current; i -= 1) {
      const m = messages[i];
      if (m?.role === 'assistant') {
        found = m;
        break;
      }
    }
    if (!found) return;

    const plain = plainTextForSpeech(found.content);
    baselineIndexRef.current = messages.length - 1;

    if (!plain) {
      setStatus('idle');
      return;
    }

    setLastAssistant(plain);
    setStatus('speaking');

    speakText(plain, () => {
      if (!mountedRef.current) return;
      setStatus('idle');
    });
  }, [messages, status, visible]);

  useEffect(() => {
    if (!visible) return;
    if (status !== 'thinking') return;
    const watchdog = setTimeout(() => {
      if (!mountedRef.current || status !== 'thinking') return;
      setErrorText('No response yet. Tap the orb to try again.');
      setStatus('idle');
    }, 25000);
    return () => clearTimeout(watchdog);
  }, [status, visible]);

  const handleEnd = useCallback(() => {
    clearSilenceTimer();
    bufferRef.current = '';
    try {
      stopVoice();
    } catch {}
    stopSpeaking();
    setStatus('idle');
    onClose();
  }, [clearSilenceTimer, onClose, stopVoice]);

  const handleTapOrb = useCallback(() => {
    if (status === 'speaking') {
      stopSpeaking();
      setStatus('idle');
      return;
    }
    if (status === 'listening') {
      void finalizeTurn();
      return;
    }
    if (status === 'idle' && !sending) {
      if (!voiceSupported) {
        setErrorText("Voice mode isn't supported on this device.");
        return;
      }
      setErrorText('');
      bufferRef.current = '';
      clearSilenceTimer();
      setStatus('listening');
      void startVoice();
    }
  }, [status, sending, voiceSupported, finalizeTurn, startVoice, clearSilenceTimer]);

  const statusLabel =
    status === 'listening'
      ? 'Listening… (tap to send)'
      : status === 'thinking'
      ? 'Thinking…'
      : status === 'speaking'
      ? 'Speaking… (tap to interrupt)'
      : sending
      ? 'Please wait…'
      : 'Tap to talk';

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={handleEnd}>
      <View
        style={[
          styles.container,
          { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 },
        ]}
      >
        <View style={styles.header}>
          <Text style={styles.title}>
            <Text style={styles.titleBrand}>TravelMate </Text>
            <Text style={styles.titleSub}>Voice</Text>
          </Text>
        </View>

        <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
          {lastUser ? (
            <View style={[styles.bubble, styles.userBubble]}>
              <Text style={styles.userText}>"{lastUser}"</Text>
            </View>
          ) : null}
          {interimUser ? (
            <View style={[styles.bubble, styles.userBubble, styles.interimBubble]}>
              <Text style={[styles.userText, styles.interimText]}>{interimUser}</Text>
            </View>
          ) : null}
          {lastAssistant ? (
            <View style={[styles.bubble, styles.assistantBubble]}>
              <Text style={styles.assistantText}>{lastAssistant}</Text>
            </View>
          ) : null}
          {!lastUser && !lastAssistant && !interimUser ? (
            <Text style={styles.hint}>Say something to start…</Text>
          ) : null}
          {errorText ? <Text style={styles.error}>{errorText}</Text> : null}
        </ScrollView>

        <View style={styles.controls}>
          <Pressable
            onPress={handleTapOrb}
            style={({ pressed }) => [
              styles.orb,
              status === 'listening' ? styles.orbListening : null,
              status === 'thinking' ? styles.orbThinking : null,
              status === 'speaking' ? styles.orbSpeaking : null,
              pressed ? { opacity: 0.85 } : null,
            ]}
            accessibilityRole="button"
            accessibilityLabel={statusLabel}
          >
            {status === 'thinking' ? (
              <ActivityIndicator color="#ffffff" size="large" />
            ) : (
              <View style={styles.waveRow}>
                <View style={[styles.waveBar, styles.waveBarSm]} />
                <View style={[styles.waveBar, styles.waveBarMd]} />
                <View style={[styles.waveBar, styles.waveBarLg]} />
                <View style={[styles.waveBar, styles.waveBarMd]} />
                <View style={[styles.waveBar, styles.waveBarSm]} />
              </View>
            )}
          </Pressable>
          <Text style={styles.status}>{statusLabel}</Text>
          <Pressable
            onPress={handleEnd}
            style={({ pressed }) => [styles.endButton, pressed ? { opacity: 0.85 } : null]}
          >
            <Text style={styles.endButtonText}>End</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0f172a',
    paddingHorizontal: 20,
  },
  header: {
    alignItems: 'center',
    paddingBottom: 10,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
  },
  titleBrand: {
    color: '#ffffff',
  },
  titleSub: {
    color: 'rgba(255,255,255,0.62)',
    fontWeight: '500',
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    paddingVertical: 20,
    gap: 14,
  },
  bubble: {
    maxWidth: '86%',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 20,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: 'rgba(148,163,184,0.22)',
  },
  userText: {
    color: '#f1f5f9',
    fontStyle: 'italic',
    fontSize: 15,
    lineHeight: 22,
  },
  interimBubble: {
    backgroundColor: 'rgba(14,165,233,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(14,165,233,0.55)',
  },
  interimText: {
    color: 'rgba(241,245,249,0.85)',
    fontStyle: 'normal',
  },
  assistantBubble: {
    alignSelf: 'flex-start',
    backgroundColor: 'transparent',
    paddingLeft: 4,
  },
  assistantText: {
    color: '#f8fafc',
    fontSize: 15,
    lineHeight: 22,
  },
  hint: {
    alignSelf: 'center',
    color: 'rgba(226,232,240,0.55)',
    fontSize: 14,
    marginTop: 40,
  },
  error: {
    alignSelf: 'center',
    color: '#fca5a5',
    fontSize: 13,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  controls: {
    alignItems: 'center',
    gap: 10,
    paddingTop: 10,
    paddingBottom: 6,
  },
  orb: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#1e3a8a',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0ea5e9',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  orbListening: {
    backgroundColor: '#0ea5e9',
  },
  orbThinking: {
    backgroundColor: '#475569',
  },
  orbSpeaking: {
    backgroundColor: '#0284c7',
  },
  waveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 36,
  },
  waveBar: {
    width: 5,
    backgroundColor: '#e5e7eb',
    borderRadius: 3,
  },
  waveBarSm: {
    height: 10,
  },
  waveBarMd: {
    height: 20,
  },
  waveBarLg: {
    height: 32,
  },
  status: {
    color: 'rgba(226,232,240,0.75)',
    fontSize: 13,
  },
  endButton: {
    marginTop: 4,
    minWidth: 120,
    height: 42,
    paddingHorizontal: 20,
    borderRadius: 21,
    backgroundColor: '#2563eb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  endButtonText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 14,
  },
});