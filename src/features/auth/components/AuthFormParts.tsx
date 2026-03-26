import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';
import { authTheme } from './AuthScaffold';

export function FormField({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry = false,
  autoCapitalize = 'none',
  keyboardType,
  editable = true,
  autoComplete,
  textContentType,
  returnKeyType,
}: {
  label: string;
  value: string;
  onChangeText?: (value: string) => void;
  placeholder: string;
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  keyboardType?: TextInputProps['keyboardType'];
  editable?: boolean;
  autoComplete?: TextInputProps['autoComplete'];
  textContentType?: TextInputProps['textContentType'];
  returnKeyType?: TextInputProps['returnKeyType'];
}) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={'rgba(17, 24, 39, 0.34)'}
        style={[
          styles.input,
          focused ? styles.inputFocused : null,
          !editable ? styles.inputDisabled : null,
        ]}
        secureTextEntry={secureTextEntry}
        autoCapitalize={autoCapitalize}
        keyboardType={keyboardType}
        autoCorrect={false}
        autoComplete={autoComplete}
        textContentType={textContentType}
        returnKeyType={returnKeyType}
        editable={editable}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
    </View>
  );
}

export function ErrorNotice({ message }: { message: string | null }) {
  if (!message) return null;

  return (
    <View style={styles.errorBox}>
      <Text style={styles.errorTitle}>Something went wrong</Text>
      <Text style={styles.errorText}>{message}</Text>
    </View>
  );
}

export function InfoNotice({ message, tone = 'neutral' }: { message: string; tone?: 'neutral' | 'success' }) {
  return (
    <View style={[styles.infoBox, tone === 'success' ? styles.infoBoxSuccess : null]}>
      <Text style={[styles.infoText, tone === 'success' ? styles.infoTextSuccess : null]}>{message}</Text>
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
}) {
  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.primaryButton,
        pressed && !isDisabled ? styles.buttonPressed : null,
        isDisabled ? styles.buttonDisabled : null,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={authTheme.colors.white} />
      ) : (
        <Text style={styles.primaryButtonText}>{label}</Text>
      )}
    </Pressable>
  );
}

export function SecondaryButton({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.secondaryButton,
        pressed && !disabled ? styles.buttonPressed : null,
        disabled ? styles.buttonDisabled : null,
      ]}
    >
      <Text style={styles.secondaryButtonText}>{label}</Text>
    </Pressable>
  );
}

export function TextLink({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [pressed && !disabled ? styles.buttonPressed : null]}>
      <Text style={[styles.linkText, disabled ? styles.linkDisabled : null]}>{label}</Text>
    </Pressable>
  );
}

export function GoogleButton({
  label,
  onPress,
  disabled = false,
  loading = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.googleButton,
        pressed && !isDisabled ? styles.buttonPressed : null,
        isDisabled ? styles.buttonDisabled : null,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={authTheme.colors.text} />
      ) : (
        <>
          <Image
            source={{ uri: 'https://www.google.com/favicon.ico' }}
            style={styles.googleLogo}
            resizeMode="contain"
          />
          <Text style={styles.googleButtonText}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export function OrDivider() {
  return (
    <View style={styles.dividerRow}>
      <View style={styles.dividerLine} />
      <View style={styles.dividerChip}>
        <Text style={styles.dividerText}>or</Text>
      </View>
      <View style={styles.dividerLine} />
    </View>
  );
}

const styles = StyleSheet.create({
  fieldGroup: {
    gap: 7,
  },
  label: {
    color: authTheme.colors.textSoft,
    fontSize: 14,
    fontWeight: '800',
  },
  input: {
    minHeight: 46,
    borderRadius: authTheme.radius.field,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.26)',
    backgroundColor: '#DCE3F1',
    color: authTheme.colors.text,
    fontSize: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  inputFocused: {
    borderColor: 'rgba(0, 250, 154, 0.42)',
    backgroundColor: '#E6ECF8',
  },
  inputDisabled: {
    opacity: 0.7,
  },
  errorBox: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.18)',
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 4,
  },
  errorTitle: {
    color: '#7F1D1D',
    fontSize: 13,
    fontWeight: '800',
  },
  errorText: {
    color: '#991B1B',
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
  },
  infoBox: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(17, 24, 39, 0.08)',
    backgroundColor: 'rgba(0, 250, 154, 0.08)',
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  infoBoxSuccess: {
    borderColor: 'rgba(0, 250, 154, 0.20)',
    backgroundColor: 'rgba(0, 250, 154, 0.12)',
  },
  infoText: {
    color: authTheme.colors.textSoft,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
  },
  infoTextSuccess: {
    color: '#065F46',
  },
  googleButton: {
    minHeight: 46,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(17, 24, 39, 0.10)',
    backgroundColor: 'rgba(255,255,255,0.82)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
  googleLogo: {
    width: 20,
    height: 20,
  },
  googleButtonText: {
    color: '#1F2937',
    fontSize: 15,
    fontWeight: '800',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.10)',
  },
  dividerChip: {
    paddingHorizontal: 8,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.9)',
  },
  dividerText: {
    color: 'rgba(17, 24, 39, 0.42)',
    fontSize: 12,
    fontWeight: '800',
  },
  primaryButton: {
    minHeight: 50,
    borderRadius: authTheme.radius.pill,
    backgroundColor: authTheme.colors.dark,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    marginTop: 2,
    shadowColor: '#0F172A',
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  primaryButtonText: {
    color: authTheme.colors.white,
    fontSize: 16,
    fontWeight: '900',
  },
  secondaryButton: {
    minHeight: 46,
    borderRadius: authTheme.radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(17, 24, 39, 0.10)',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  secondaryButtonText: {
    color: authTheme.colors.dark,
    fontSize: 15,
    fontWeight: '800',
  },
  linkText: {
    color: 'rgba(17, 24, 39, 0.58)',
    fontSize: 14,
    fontWeight: '800',
  },
  linkDisabled: {
    color: 'rgba(17, 24, 39, 0.30)',
  },
  buttonPressed: {
    opacity: 0.88,
  },
  buttonDisabled: {
    opacity: 0.55,
  },
});