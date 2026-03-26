import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import AppScreen from '../../../components/common/AppScreen';
import KeyboardResponsiveScrollView from '../../../components/common/KeyboardResponsiveScrollView';
import { theme } from '../../../config/theme';
import { useSettingsStore } from '../../../store/settings.store';
import { useAuthStore } from '../../auth/store/auth.store';
import { logout } from '../../auth/services/auth.service';
import {
  changeCurrentUserPassword,
  loadUserProfile,
  saveUserProfile,
  uploadUserProfilePhoto,
  userHasPasswordProvider,
} from '../../../services/firebase/profile.service';
import { buildProfileStatsText, buildProfileSummary } from '../utils/profileSummary';

function SettingField({
  label,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  editable = true,
  keyboardType = 'default',
  secureTextEntry = false,
  autoCapitalize = 'sentences',
}: {
  label: string;
  value: string;
  onChangeText?: (value: string) => void;
  placeholder: string;
  multiline?: boolean;
  editable?: boolean;
  keyboardType?: 'default' | 'email-address';
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
}) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.textSecondary}
        style={[styles.input, multiline ? styles.inputMultiline : null, !editable ? styles.inputDisabled : null]}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        editable={editable}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
      />
    </View>
  );
}

function initialsFromProfile(name: string, email: string) {
  const source = String(name || email || 'U').trim();
  return source.charAt(0).toUpperCase() || 'U';
}

export default function SettingsScreen() {
  const authUser = useAuthStore((state) => state.user);
  const setError = useAuthStore((state) => state.setError);
  const clearError = useAuthStore((state) => state.clearError);
  const clearSignupDraft = useAuthStore((state) => state.clearSignupDraft);
  const setScreenMode = useAuthStore((state) => state.setScreenMode);

  const voiceResponseMode = useSettingsStore((state) => state.voiceResponseMode);
  const useLargeText = useSettingsStore((state) => state.useLargeText);
  const profileLoaded = useSettingsStore((state) => state.profileLoaded);
  const profileLoading = useSettingsStore((state) => state.profileLoading);
  const profileSaving = useSettingsStore((state) => state.profileSaving);
  const photoUploading = useSettingsStore((state) => state.photoUploading);
  const profileError = useSettingsStore((state) => state.profileError);
  const profileDraft = useSettingsStore((state) => state.profileDraft);
  const setVoiceResponseMode = useSettingsStore((state) => state.setVoiceResponseMode);
  const setUseLargeText = useSettingsStore((state) => state.setUseLargeText);
  const setProfileLoading = useSettingsStore((state) => state.setProfileLoading);
  const setProfileSaving = useSettingsStore((state) => state.setProfileSaving);
  const setPhotoUploading = useSettingsStore((state) => state.setPhotoUploading);
  const setProfileError = useSettingsStore((state) => state.setProfileError);
  const hydrateProfileDraft = useSettingsStore((state) => state.hydrateProfileDraft);
  const updateProfileDraft = useSettingsStore((state) => state.updateProfileDraft);

  const [logoutLoading, setLogoutLoading] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

const canChangePassword = useMemo(() => userHasPasswordProvider(authUser), [authUser]);
const profileStats = useMemo(() => buildProfileStatsText(profileDraft), [profileDraft]);
const profileSummaryPreview = useMemo(() => buildProfileSummary(profileDraft), [profileDraft]);
const currentDisplayName = profileDraft.displayName || authUser?.displayName || 'Traveler';
const currentEmail = profileDraft.email || authUser?.email || '';
const avatarInitial = initialsFromProfile(currentDisplayName, currentEmail);

const hasUsableProfileDraft = useMemo(() => {
  return Boolean(
    profileDraft.displayName?.trim() ||
      profileDraft.email?.trim() ||
      profileDraft.homeBase?.trim() ||
      profileDraft.bio?.trim() ||
      profileDraft.travelPreferences?.trim() ||
      profileDraft.interests?.trim() ||
      profileDraft.travelStyle?.trim() ||
      profileDraft.budgetStyle?.trim() ||
      profileDraft.personalTravelNotes?.trim() ||
      profileDraft.photoURL?.trim(),
  );
}, [profileDraft]);

const showBlockingProfileLoader = profileLoading && !profileLoaded && !hasUsableProfileDraft;
const showInlineProfileSync = profileLoading && hasUsableProfileDraft && !profileSaving && !photoUploading;

  useEffect(() => {
    if (!authUser?.uid || profileLoaded) return;

    let active = true;

    const run = async () => {
      setProfileLoading(true);
      setProfileError(null);

      try {
        const profile = await loadUserProfile(authUser.uid, authUser);

        if (!active) return;

        hydrateProfileDraft(profile);
      } catch (error) {
        if (!active) return;

        setProfileError(error instanceof Error ? error.message : 'Could not load your settings.');
        setProfileLoading(false);
      }
    };

    run();

    return () => {
      active = false;
    };
  }, [authUser?.uid, profileLoaded, hydrateProfileDraft, setProfileError, setProfileLoading]);
  async function handleSaveProfile() {
    if (!authUser?.uid || !authUser) return;

    setProfileSaving(true);
    setProfileError(null);

    try {
      const nextProfile = await saveUserProfile(authUser.uid, authUser, profileDraft);
      hydrateProfileDraft(nextProfile);
      Alert.alert('Profile updated', 'Your profile and travel preferences are now saved for chat personalization.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to update profile.';
      setProfileError(message);
      Alert.alert('Unable to save profile', message);
    } finally {
      setProfileSaving(false);
    }
  }

  async function handlePickPhoto() {
    if (!authUser?.uid || photoUploading) return;

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Permission needed', 'Allow photo library access so you can upload a profile photo.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.85,
      selectionLimit: 1,
    });

    if (result.canceled || !result.assets?.[0]?.uri) {
      return;
    }

    setPhotoUploading(true);
    setProfileError(null);

    try {
      const upload = await uploadUserProfilePhoto({
        uid: authUser.uid,
        imageUri: result.assets[0].uri,
        previousPhotoPath: profileDraft.photoPath,
      });

      updateProfileDraft(upload);
      Alert.alert('Photo updated', 'Your profile photo was uploaded successfully.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Photo upload failed.';
      setProfileError(message);
      Alert.alert('Unable to upload photo', message);
    } finally {
      setPhotoUploading(false);
    }
  }

  async function handleChangePassword() {
    if (changingPassword) return;

    setChangingPassword(true);

    try {
      await changeCurrentUserPassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      Alert.alert('Password updated', 'Your password has been changed successfully.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unable to change password.';
      Alert.alert('Password update failed', message);
    } finally {
      setChangingPassword(false);
    }
  }

  async function handleLogout() {
    clearError();
    setLogoutLoading(true);

    try {
      await logout();
      clearSignupDraft();
      setScreenMode('login');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Logout failed.');
    } finally {
      setLogoutLoading(false);
    }
  }

  return (
    <AppScreen>
      <KeyboardResponsiveScrollView contentContainerStyle={styles.content} bottomSpacing={theme.spacing.xl}>
        <View style={styles.heroCard}>
          <View style={styles.heroTextWrap}>
            <Text style={styles.eyebrow}>Profile and travel preferences</Text>
            <Text style={styles.title}>Keep your profile clean, current, and useful for trip planning.</Text>
            <Text style={styles.subtitle}>
              Your saved settings are stored in Firebase and reused by the same backend chat profile path as web.
            </Text>
            <View style={styles.chipRow}>
              <View style={styles.chip}>
                <Text style={styles.chipText}>AI-aware profile</Text>
              </View>
              <View style={styles.chip}>
                <Text style={styles.chipText}>Firestore synced</Text>
              </View>
              <View style={styles.chip}>
                <Text style={styles.chipText}>Stable mobile settings</Text>
              </View>
            </View>

            {showInlineProfileSync ? (
              <View style={styles.syncRow}>
                <ActivityIndicator size="small" color={theme.colors.primary} />
                <Text style={styles.syncText}>Syncing your latest saved settings…</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.snapshotCard}>
            <View style={styles.avatarWrap}>
              {profileDraft.photoURL ? (
                <Image source={{ uri: profileDraft.photoURL }} style={styles.avatarImage} />
              ) : (
                <Text style={styles.avatarText}>{avatarInitial}</Text>
              )}
            </View>
            <Text style={styles.snapshotName}>{currentDisplayName}</Text>
            <Text style={styles.snapshotEmail}>{currentEmail || 'No email available'}</Text>
            <Text style={styles.snapshotMeta}>{profileStats || 'No travel profile saved yet.'}</Text>
          </View>
        </View>

        {showBlockingProfileLoader ? (
          <View style={styles.statusCard}>
            <ActivityIndicator color={theme.colors.primary} />
            <Text style={styles.statusText}>Loading your saved settings…</Text>
          </View>
        ) : null}

        {profileError ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorTitle}>Settings issue</Text>
            <Text style={styles.errorText}>{profileError}</Text>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Profile</Text>
          <Text style={styles.sectionSubtitle}>Update your identity, home base, and photo without breaking the rest of the app flow.</Text>

          <View style={styles.profileRow}>
            <View style={styles.avatarWrapSmall}>
              {profileDraft.photoURL ? (
                <Image source={{ uri: profileDraft.photoURL }} style={styles.avatarImage} />
              ) : (
                <Text style={styles.avatarText}>{avatarInitial}</Text>
              )}
            </View>

            <View style={styles.profileMetaWrap}>
              <Text style={styles.profileName}>{currentDisplayName}</Text>
              <Text style={styles.profileEmail}>{currentEmail}</Text>
              <Pressable
                onPress={handlePickPhoto}
                disabled={photoUploading || profileSaving}
                style={({ pressed }) => [styles.secondaryButton, pressed ? styles.pressed : null, photoUploading ? styles.disabled : null]}
              >
                {photoUploading ? (
                  <ActivityIndicator color={theme.colors.text} />
                ) : (
                  <Text style={styles.secondaryButtonText}>{profileDraft.photoURL ? 'Replace photo' : 'Upload photo'}</Text>
                )}
              </Pressable>
              <Text style={styles.helpText}>Square crop, one image at a time, stored in Firebase Storage.</Text>
            </View>
          </View>

          <SettingField
            label="Display name"
            value={profileDraft.displayName}
            onChangeText={(value) => updateProfileDraft({ displayName: value })}
            placeholder="e.g., Arvince"
            autoCapitalize="words"
          />
          <SettingField
            label="Email"
            value={currentEmail}
            placeholder="Email address"
            editable={false}
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <SettingField
            label="Home base"
            value={profileDraft.homeBase}
            onChangeText={(value) => updateProfileDraft({ homeBase: value })}
            placeholder="e.g., Cebu City"
            autoCapitalize="words"
          />
          <SettingField
            label="Bio"
            value={profileDraft.bio}
            onChangeText={(value) => updateProfileDraft({ bio: value })}
            placeholder="Tell TravelMate AI how you usually travel."
            multiline
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Travel preferences</Text>
          <Text style={styles.sectionSubtitle}>These fields map to the same Firestore profile structure the web app uses for chat personalization.</Text>

          <SettingField
            label="Travel preferences"
            value={profileDraft.travelPreferences}
            onChangeText={(value) => updateProfileDraft({ travelPreferences: value })}
            placeholder="e.g., food, beaches, culture"
          />
          <SettingField
            label="Interests"
            value={profileDraft.interests}
            onChangeText={(value) => updateProfileDraft({ interests: value })}
            placeholder="e.g., sunrise hikes, museums, coffee"
          />
          <SettingField
            label="Travel style"
            value={profileDraft.travelStyle}
            onChangeText={(value) => updateProfileDraft({ travelStyle: value })}
            placeholder="e.g., relaxed, balanced, packed"
          />
          <SettingField
            label="Budget style"
            value={profileDraft.budgetStyle}
            onChangeText={(value) => updateProfileDraft({ budgetStyle: value })}
            placeholder="budget, mid-range, or luxury"
            autoCapitalize="none"
          />
          <SettingField
            label="Personal travel notes"
            value={profileDraft.personalTravelNotes}
            onChangeText={(value) => updateProfileDraft({ personalTravelNotes: value })}
            placeholder="Food limits, pacing preferences, transport comfort, or anything else that should affect your trips."
            multiline
          />

          <View style={styles.summaryBox}>
            <Text style={styles.summaryLabel}>AI profile summary preview</Text>
            <Text style={styles.summaryText}>
              {profileSummaryPreview || 'Save your profile to generate the chat context summary used by the backend.'}
            </Text>
          </View>

          <Pressable
            onPress={handleSaveProfile}
            disabled={profileSaving || photoUploading}
            style={({ pressed }) => [styles.primaryButton, pressed ? styles.pressed : null, profileSaving ? styles.disabled : null]}
          >
            {profileSaving ? <ActivityIndicator color={theme.colors.text} /> : <Text style={styles.primaryButtonText}>Save profile</Text>}
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>App preferences</Text>
          <Text style={styles.sectionSubtitle}>Keep lightweight device-level preferences stable across reopen and refresh.</Text>

          <View style={styles.optionGrid}>
            {(['short', 'detailed'] as const).map((mode) => (
              <Pressable
                key={mode}
                onPress={() => setVoiceResponseMode(mode)}
                style={({ pressed }) => [
                  styles.optionCard,
                  voiceResponseMode === mode ? styles.optionCardActive : null,
                  pressed ? styles.pressed : null,
                ]}
              >
                <Text style={styles.optionTitle}>{mode === 'short' ? 'Short answers' : 'Detailed answers'}</Text>
                <Text style={styles.optionBody}>
                  {mode === 'short' ? 'Best for future voice replies and faster reading.' : 'Best when you want more travel detail on screen.'}
                </Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.toggleRow}>
            <View style={styles.toggleMeta}>
              <Text style={styles.optionTitle}>Large text</Text>
              <Text style={styles.optionBody}>Stores a lightweight readability preference without touching navigation state.</Text>
            </View>
            <Switch value={useLargeText} onValueChange={setUseLargeText} trackColor={{ false: theme.colors.border, true: theme.colors.primary }} />
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Security</Text>
          <Text style={styles.sectionSubtitle}>Only password accounts can change passwords here. Other auth flows stay untouched.</Text>

          {canChangePassword ? (
            <>
              <SettingField
                label="Current password"
                value={currentPassword}
                onChangeText={setCurrentPassword}
                placeholder="Enter current password"
                secureTextEntry
                autoCapitalize="none"
              />
              <SettingField
                label="New password"
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="At least 6 characters"
                secureTextEntry
                autoCapitalize="none"
              />
              <SettingField
                label="Confirm new password"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Repeat the new password"
                secureTextEntry
                autoCapitalize="none"
              />
              <Pressable
                onPress={handleChangePassword}
                disabled={changingPassword}
                style={({ pressed }) => [styles.secondaryButton, pressed ? styles.pressed : null, changingPassword ? styles.disabled : null]}
              >
                {changingPassword ? (
                  <ActivityIndicator color={theme.colors.text} />
                ) : (
                  <Text style={styles.secondaryButtonText}>Change password</Text>
                )}
              </Pressable>
            </>
          ) : (
            <View style={styles.infoBox}>
              <Text style={styles.infoText}>This account does not use email-password sign-in, so password change is not shown here.</Text>
            </View>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Account</Text>
          <Text style={styles.sectionSubtitle}>Signing out keeps tabs and app wiring intact, then returns you to the auth flow cleanly.</Text>
          <Pressable
            onPress={handleLogout}
            disabled={logoutLoading}
            style={({ pressed }) => [styles.dangerButton, pressed ? styles.pressed : null, logoutLoading ? styles.disabled : null]}
          >
            {logoutLoading ? <ActivityIndicator color={theme.colors.text} /> : <Text style={styles.primaryButtonText}>Log out</Text>}
          </Pressable>
        </View>
      </KeyboardResponsiveScrollView>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: theme.spacing.lg,
    gap: theme.spacing.lg,
  },
  heroCard: {
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg,
    gap: theme.spacing.lg,
  },
  heroTextWrap: {
    gap: theme.spacing.md,
  },
  eyebrow: {
    color: theme.colors.primary,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  title: {
    color: theme.colors.text,
    fontSize: theme.fontSize.xl,
    fontWeight: '700',
    lineHeight: 30,
  },
  subtitle: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.md,
    lineHeight: 22,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.sm,
  },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    fontWeight: '600',
  },
  snapshotCard: {
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    padding: theme.spacing.lg,
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  avatarWrap: {
    width: 88,
    height: 88,
    borderRadius: 44,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
  },
  avatarWrapSmall: {
    width: 72,
    height: 72,
    borderRadius: 36,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarText: {
    color: theme.colors.text,
    fontSize: 28,
    fontWeight: '700',
  },
  snapshotName: {
    color: theme.colors.text,
    fontSize: theme.fontSize.lg,
    fontWeight: '700',
  },
  snapshotEmail: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.md,
  },
  snapshotMeta: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    textAlign: 'center',
  },
  statusCard: {
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
  },
  statusText: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.md,
  },
  errorCard: {
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.danger,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg,
    gap: theme.spacing.xs,
  },
  errorTitle: {
    color: theme.colors.danger,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
  },
  errorText: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
  },
  card: {
    borderRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    padding: theme.spacing.lg,
    gap: theme.spacing.md,
  },
  sectionTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.lg,
    fontWeight: '700',
  },
  sectionSubtitle: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
  },
  profileRow: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    alignItems: 'center',
  },
  profileMetaWrap: {
    flex: 1,
    gap: theme.spacing.xs,
  },
  profileName: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
  },
  profileEmail: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
  },
  helpText: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 18,
  },
  fieldWrap: {
    gap: theme.spacing.xs,
  },
  fieldLabel: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    fontWeight: '600',
  },
  input: {
    minHeight: 48,
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
  },
  inputMultiline: {
    minHeight: 104,
  },
  inputDisabled: {
    opacity: 0.7,
  },
  summaryBox: {
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    padding: theme.spacing.md,
    gap: theme.spacing.xs,
  },
  summaryLabel: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
  },
  summaryText: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
  },
  optionGrid: {
    gap: theme.spacing.md,
  },
  optionCard: {
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    padding: theme.spacing.md,
    gap: theme.spacing.xs,
  },
  optionCardActive: {
    borderColor: theme.colors.primary,
  },
  optionTitle: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
  },
  optionBody: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
  },
  toggleRow: {
    minHeight: 72,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  toggleMeta: {
    flex: 1,
    gap: theme.spacing.xs,
  },
  infoBox: {
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    padding: theme.spacing.md,
  },
  infoText: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
    lineHeight: 20,
  },
  primaryButton: {
    minHeight: 48,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.lg,
  },
  secondaryButton: {
    minHeight: 44,
    borderRadius: theme.radius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceSoft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.md,
  },
  dangerButton: {
    minHeight: 48,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.lg,
  },
  primaryButtonText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.md,
    fontWeight: '700',
  },
  secondaryButtonText: {
    color: theme.colors.text,
    fontSize: theme.fontSize.sm,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.82,
  },
  disabled: {
    opacity: 0.55,
  },
  syncRow: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: theme.spacing.sm,
  },
  syncText: {
    color: theme.colors.textSecondary,
    fontSize: theme.fontSize.sm,
  },
});