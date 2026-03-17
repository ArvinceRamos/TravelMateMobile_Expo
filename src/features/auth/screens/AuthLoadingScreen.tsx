import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import AppScreen from '../../../components/common/AppScreen';
import { theme } from '../../../config/theme';

export default function AuthLoadingScreen() {
  return (
    <AppScreen>
      <View style={styles.container}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
        <Text style={styles.title}>Checking your account</Text>
        <Text style={styles.subtitle}>TravelMate AI is restoring your auth state.</Text>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  title: {
    color: theme.colors.text,
    fontSize: theme.fontSize.lg,
    fontWeight: '700',
  },
  subtitle: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.md,
    textAlign: 'center',
  },
});