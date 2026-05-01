import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import AppScreen from '../../../components/common/AppScreen';
import KeyboardResponsiveScrollView from '../../../components/common/KeyboardResponsiveScrollView';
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
    <View style={[styles.field, multiline ? styles.fieldFull : null]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#98A2B3"
        style={[
          styles.input,
          multiline ? styles.inputMultiline : null,
          !editable ? styles.inputDisabled : null,
        ]}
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

function WebChip({ label }: { label: string }) {
  return (
    <View style={styles.heroChip}>
      <Text style={styles.heroChipText}>{label}</Text>
    </View>
  );
}

function Section({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.sectionCard}>
      <Text style={styles.sectionEyebrow}>{title}</Text>
      {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

export default function SettingsScreen() {
  const { width } = useWindowDimensions();
  const isWide = width >= 940;
  const formTwoColumns = width >= 700;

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
  const setProfileLoaded = useSettingsStore((state) => state.setProfileLoaded);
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
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = React.useCallback(() => {
    if (!authUser?.uid) return;
    setRefreshing(true);
    // Reset profileLoaded → forces the load useEffect to re-run and re-fetch
    // the profile from Firestore, picking up any web-side edits made while
    // the screen was already mounted.
    setProfileLoaded(false);
    setTimeout(() => setRefreshing(false), 800);
  }, [authUser?.uid, setProfileLoaded]);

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
  const showInlineProfileSync =
    profileLoading && hasUsableProfileDraft && !profileSaving && !photoUploading;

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
      Alert.alert(
        'Profile updated',
        'Your profile and travel preferences are now saved for chat personalization.',
      );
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
      Alert.alert(
        'Permission needed',
        'Allow photo library access so you can upload a profile photo.',
      );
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
      <KeyboardResponsiveScrollView
        contentContainerStyle={styles.content}
        bottomSpacing={28}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
        }
      >
        <View style={styles.pageHeader}>
          <Text style={styles.pageTitle}>Settings</Text>
        </View>

        {showBlockingProfileLoader ? (
          <View style={styles.stateCard}>
            <ActivityIndicator color="#00D084" />
            <Text style={styles.stateText}>Loading your profile and travel preferences…</Text>
          </View>
        ) : null}

        {profileError ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorTitle}>Settings sync issue</Text>
            <Text style={styles.errorText}>{profileError}</Text>
          </View>
        ) : null}

        <View style={styles.settingsShell}>
          <View style={[styles.heroCard, isWide ? styles.heroCardWide : null]}>
            <View style={styles.heroMain}>
              <Text style={styles.heroEyebrow}>Profile and travel preferences</Text>
              <Text style={styles.heroTitle}>
                Keep your profile clean, current, and useful for trip planning.
              </Text>
              <Text style={styles.heroSubtitle}>
                Your saved preferences are used by TravelMate AI to shape itineraries, pacing,
                food suggestions, and recommendation style.
              </Text>

              <View style={styles.heroChips}>
                <WebChip label="AI-aware profile" />
                <WebChip label="Firebase synced" />
                <WebChip label="Secure account controls" />
              </View>
            </View>

            <View style={styles.snapshotCard}>
              {profileDraft.photoURL ? (
                <Image source={{ uri: profileDraft.photoURL }} style={styles.snapshotAvatarImage} />
              ) : (
                <View style={[styles.snapshotAvatar, styles.snapshotAvatarFallback]}>
                  <Text style={styles.snapshotAvatarText}>{avatarInitial}</Text>
                </View>
              )}

              <View style={styles.snapshotMeta}>
                <Text style={styles.snapshotName} numberOfLines={1}>
                  {currentDisplayName}
                </Text>
                <Text style={styles.snapshotEmail} numberOfLines={2}>
                  {currentEmail || 'No email yet'}
                </Text>
                <Text style={styles.snapshotSub} numberOfLines={2}>
                  {profileStats || 'Add preferences to improve itinerary quality.'}
                </Text>
              </View>
            </View>
          </View>

          <View style={[styles.grid, isWide ? styles.gridWide : null]}>
            <View style={styles.leftColumn}>
              <Section
                title="User information"
                subtitle="Update your public profile, photo, and trip guidance preferences."
              >
                <View style={styles.profileRow}>
                  {profileDraft.photoURL ? (
                    <Image source={{ uri: profileDraft.photoURL }} style={styles.profileAvatarImage} />
                  ) : (
                    <View style={[styles.profileAvatar, styles.profileAvatarFallback]}>
                      <Text style={styles.profileAvatarText}>{avatarInitial}</Text>
                    </View>
                  )}

                  <View style={styles.profileMetaBlock}>
                    <View style={styles.profileMetaText}>
                      <Text style={styles.profileName}>{currentDisplayName}</Text>
                      <Text style={styles.profileEmail} numberOfLines={2}>
                        {currentEmail || 'No email yet'}
                      </Text>
                    </View>

                    <View style={styles.photoActions}>
                      <Pressable
                        onPress={handlePickPhoto}
                        disabled={photoUploading}
                        style={({ pressed }) => [
                          styles.pillButton,
                          photoUploading ? styles.buttonDisabled : null,
                          pressed ? styles.pressed : null,
                        ]}
                      >
                        {photoUploading ? (
                          <ActivityIndicator color="#1F2937" size="small" />
                        ) : (
                          <Text style={styles.pillButtonText}>Replace photo</Text>
                        )}
                      </Pressable>
                      <Text style={styles.helpText}>JPG or PNG, square crop, up to 6MB.</Text>
                    </View>
                  </View>
                </View>

                {showInlineProfileSync ? (
                  <Text style={styles.inlineSyncText}>Refreshing saved profile…</Text>
                ) : null}

                <View style={[styles.formGrid, !formTwoColumns ? styles.formGridSingle : null]}>
                  <SettingField
                    label="Display name"
                    value={profileDraft.displayName}
                    onChangeText={(value) => updateProfileDraft({ displayName: value })}
                    placeholder="Your display name"
                    autoCapitalize="words"
                  />
                  <SettingField
                    label="Email"
                    value={profileDraft.email}
                    onChangeText={(value) => updateProfileDraft({ email: value })}
                    placeholder="you@example.com"
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                  <SettingField
                    label="Home base"
                    value={profileDraft.homeBase}
                    onChangeText={(value) => updateProfileDraft({ homeBase: value })}
                    placeholder="City or home airport"
                  />
                  <SettingField
                    label="Travel style"
                    value={profileDraft.travelStyle}
                    onChangeText={(value) => updateProfileDraft({ travelStyle: value })}
                    placeholder="Relaxed, packed, balanced"
                  />
                  <SettingField
                    label="Budget style"
                    value={profileDraft.budgetStyle}
                    onChangeText={(value) => updateProfileDraft({ budgetStyle: value })}
                    placeholder="Budget, mid-range, luxury"
                  />
                  <SettingField
                    label="Travel preferences"
                    value={profileDraft.travelPreferences}
                    onChangeText={(value) => updateProfileDraft({ travelPreferences: value })}
                    placeholder="Walkable areas, museums, food markets"
                  />
                  <SettingField
                    label="Interests"
                    value={profileDraft.interests}
                    onChangeText={(value) => updateProfileDraft({ interests: value })}
                    placeholder="Food, culture, beaches, nightlife"
                  />
                  <SettingField
                    label="Bio"
                    value={profileDraft.bio}
                    onChangeText={(value) => updateProfileDraft({ bio: value })}
                    placeholder="A short travel profile"
                    multiline
                  />
                  <SettingField
                    label="Personal travel notes"
                    value={profileDraft.personalTravelNotes}
                    onChangeText={(value) => updateProfileDraft({ personalTravelNotes: value })}
                    placeholder="Mobility needs, early starts, food rules, pace notes"
                    multiline
                  />
                </View>

                <View style={styles.actionsRow}>
                  <Pressable
                    onPress={handleSaveProfile}
                    disabled={profileSaving}
                    style={({ pressed }) => [
                      styles.primaryButton,
                      profileSaving ? styles.buttonDisabled : null,
                      pressed ? styles.pressed : null,
                    ]}
                  >
                    {profileSaving ? (
                      <ActivityIndicator color="#FFFFFF" size="small" />
                    ) : (
                      <Text style={styles.primaryButtonText}>Save profile</Text>
                    )}
                  </Pressable>
                </View>
              </Section>

              <Section
                title="Travel profile for AI"
                subtitle="These fields are saved to your profile and injected into TravelMate AI context automatically."
              >
                <View style={styles.previewBox}>
                  <Text style={styles.previewLabel}>AI context preview</Text>
                  <Text style={styles.previewText}>
                    {profileSummaryPreview || 'Your saved travel preferences will appear here and be used by the AI.'}
                  </Text>
                </View>
              </Section>
            </View>

            <View style={styles.rightColumn}>
              <Section
                title="TravelMate preferences"
                subtitle="Keep mobile behavior aligned with how you want the app to answer."
              >
                <View style={styles.preferenceList}>
                  <View style={styles.preferenceRow}>
                    <View style={styles.preferenceTextBlock}>
                      <Text style={styles.preferenceTitle}>Voice response mode</Text>
                      <Text style={styles.preferenceSubtitle}>
                        Short is quicker for voice. Detailed gives fuller travel guidance.
                      </Text>
                    </View>

                    <View style={styles.segmentShell}>
                      <Pressable
                        onPress={() => setVoiceResponseMode('short')}
                        style={({ pressed }) => [
                          styles.segmentButton,
                          voiceResponseMode === 'short' ? styles.segmentButtonActive : null,
                          pressed ? styles.pressed : null,
                        ]}
                      >
                        <Text style={styles.segmentButtonText}>Short</Text>
                      </Pressable>

                      <Pressable
                        onPress={() => setVoiceResponseMode('detailed')}
                        style={({ pressed }) => [
                          styles.segmentButton,
                          voiceResponseMode === 'detailed' ? styles.segmentButtonActive : null,
                          pressed ? styles.pressed : null,
                        ]}
                      >
                        <Text style={styles.segmentButtonText}>Detailed</Text>
                      </Pressable>
                    </View>
                  </View>

                  <View style={styles.preferenceRow}>
                    <View style={styles.preferenceTextBlock}>
                      <Text style={styles.preferenceTitle}>Large text</Text>
                      <Text style={styles.preferenceSubtitle}>
                        Makes reading itineraries and travel replies easier on mobile.
                      </Text>
                    </View>

                    <Switch
                      value={useLargeText}
                      onValueChange={setUseLargeText}
                      trackColor={{ false: '#D7DDE5', true: '#BAF4D8' }}
                      thumbColor={useLargeText ? '#00D084' : '#F9FAFB'}
                    />
                  </View>
                </View>
              </Section>

              <Section
                title="Security"
                subtitle="Keep your account secure without affecting your saved chats or itineraries."
              >
                {!canChangePassword ? (
                  <View style={styles.infoCard}>
                    <Text style={styles.infoCardText}>
                      Your account is using a provider that does not support password changes here.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.formGridSingleWrap}>
                    <View style={styles.formGridSingle}>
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
                        placeholder="Enter new password"
                        secureTextEntry
                        autoCapitalize="none"
                      />
                      <SettingField
                        label="Confirm password"
                        value={confirmPassword}
                        onChangeText={setConfirmPassword}
                        placeholder="Confirm new password"
                        secureTextEntry
                        autoCapitalize="none"
                      />
                    </View>

                    <View style={styles.actionsRowLeft}>
                      <Pressable
                        onPress={handleChangePassword}
                        disabled={changingPassword}
                        style={({ pressed }) => [
                          styles.pillButton,
                          changingPassword ? styles.buttonDisabled : null,
                          pressed ? styles.pressed : null,
                        ]}
                      >
                        {changingPassword ? (
                          <ActivityIndicator color="#1F2937" size="small" />
                        ) : (
                          <Text style={styles.pillButtonText}>Change password</Text>
                        )}
                      </Pressable>
                    </View>
                  </View>
                )}

                <View style={styles.accountDivider} />

                <View style={styles.logoutRow}>
                  <View style={styles.preferenceTextBlock}>
                    <Text style={styles.preferenceTitle}>Log out</Text>
                    <Text style={styles.preferenceSubtitle}>
                      Ends the current session on this device and returns you to the login screen.
                    </Text>
                  </View>

                  <Pressable
                    onPress={handleLogout}
                    disabled={logoutLoading}
                    style={({ pressed }) => [
                      styles.pillButton,
                      logoutLoading ? styles.buttonDisabled : null,
                      pressed ? styles.pressed : null,
                    ]}
                  >
                    {logoutLoading ? (
                      <ActivityIndicator color="#1F2937" size="small" />
                    ) : (
                      <Text style={styles.pillButtonText}>Log out</Text>
                    )}
                  </Pressable>
                </View>
              </Section>
            </View>
          </View>
        </View>
      </KeyboardResponsiveScrollView>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 28,
    gap: 14,
  },
  pageHeader: {
    paddingHorizontal: 4,
    paddingTop: 0,
    paddingBottom: 2,
  },
  pageTitle: {
    color: '#1A1A1A',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  settingsShell: {
    gap: 18,
  },
  heroCard: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#F5F7F8',
    padding: 16,
    gap: 12,
    shadowColor: '#0F172A',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  heroCardWide: {
    flexDirection: 'row',
    alignItems: 'stretch',
    justifyContent: 'space-between',
  },
  heroMain: {
    flex: 1,
    minWidth: 0,
  },
  heroEyebrow: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    color: '#6B7280',
    marginBottom: 6,
  },
  heroTitle: {
    color: '#1A1A1A',
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '900',
  },
  heroSubtitle: {
    marginTop: 8,
    color: 'rgba(26, 26, 26, 0.72)',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
  },
  heroChips: {
    marginTop: 14,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  heroChip: {
    minHeight: 32,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(40, 85, 112, 0.18)',
    backgroundColor: 'rgba(40, 85, 112, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroChipText: {
    color: '#1F2937',
    fontSize: 12,
    fontWeight: '800',
  },
  snapshotCard: {
    minWidth: 0,
    width: '100%',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  snapshotAvatar: {
    width: 72,
    height: 72,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  snapshotAvatarImage: {
    width: 72,
    height: 72,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
  },
  snapshotAvatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  snapshotAvatarText: {
    color: '#1A1A1A',
    fontSize: 22,
    fontWeight: '900',
  },
  snapshotMeta: {
    flex: 1,
    minWidth: 0,
  },
  snapshotName: {
    color: '#1A1A1A',
    fontSize: 17,
    fontWeight: '900',
  },
  snapshotEmail: {
    marginTop: 4,
    color: 'rgba(26, 26, 26, 0.68)',
    fontSize: 14,
    fontWeight: '600',
  },
  snapshotSub: {
    marginTop: 4,
    color: 'rgba(26, 26, 26, 0.68)',
    fontSize: 14,
    fontWeight: '600',
  },
  grid: {
    gap: 18,
  },
  gridWide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  leftColumn: {
    flex: 1,
    gap: 16,
    minWidth: 0,
  },
  rightColumn: {
    flex: 1,
    gap: 16,
    minWidth: 0,
  },
  sectionCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#F5F7F8',
    padding: 20,
    shadowColor: '#0F172A',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  sectionEyebrow: {
    fontWeight: '900',
    fontSize: 13,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: '#6B7280',
  },
  sectionSubtitle: {
    marginTop: 8,
    color: 'rgba(26, 26, 26, 0.7)',
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '600',
  },
  sectionBody: {
    marginTop: 14,
    gap: 14,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
  },
  profileAvatar: {
    width: 72,
    height: 72,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  profileAvatarImage: {
    width: 72,
    height: 72,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
  },
  profileAvatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileAvatarText: {
    color: '#1A1A1A',
    fontSize: 22,
    fontWeight: '900',
  },
  profileMetaBlock: {
    flex: 1,
    minWidth: 0,
    gap: 10,
  },
  profileMetaText: {
    minWidth: 0,
  },
  profileName: {
    color: '#1A1A1A',
    fontSize: 16,
    fontWeight: '900',
  },
  profileEmail: {
    marginTop: 2,
    color: 'rgba(26, 26, 26, 0.85)',
    fontSize: 13,
    fontWeight: '800',
  },
  photoActions: {
    alignItems: 'flex-start',
    gap: 8,
  },
  helpText: {
    fontSize: 12,
    color: 'rgba(26, 26, 26, 0.58)',
    fontWeight: '700',
  },
  inlineSyncText: {
    fontSize: 12,
    lineHeight: 18,
    color: '#6B7280',
    fontWeight: '700',
  },
  formGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },
  formGridSingle: {
    width: '100%',
    gap: 14,
  },
  formGridSingleWrap: {
    gap: 14,
  },
  field: {
    width: '100%',
    gap: 6,
  },
  fieldFull: {
    width: '100%',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: 'rgba(26, 26, 26, 0.72)',
  },
  input: {
    width: '100%',
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    borderRadius: 16,
    paddingHorizontal: 13,
    backgroundColor: '#FFFFFF',
    color: '#1A1A1A',
    fontSize: 15,
    fontWeight: '600',
  },
  inputMultiline: {
    minHeight: 108,
    paddingTop: 12,
    paddingBottom: 12,
  },
  inputDisabled: {
    opacity: 0.72,
  },
  previewBox: {
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(40, 85, 112, 0.22)',
    backgroundColor: 'rgba(40, 85, 112, 0.04)',
  },
  previewLabel: {
    fontSize: 12,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 1,
    color: '#6B7280',
  },
  previewText: {
    marginTop: 8,
    color: 'rgba(26, 26, 26, 0.78)',
    fontSize: 14,
    lineHeight: 22,
    fontWeight: '600',
  },
  preferenceList: {
    gap: 14,
  },
  preferenceRow: {
    borderWidth: 1,
    borderColor: '#D7DDE5',
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    padding: 14,
    gap: 12,
  },
  preferenceTextBlock: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  preferenceTitle: {
    color: '#1A1A1A',
    fontSize: 15,
    fontWeight: '900',
  },
  preferenceSubtitle: {
    color: '#667085',
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
  },
  segmentShell: {
    flexDirection: 'row',
    gap: 8,
    padding: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#EEF2F5',
    alignSelf: 'flex-start',
  },
  segmentButton: {
    minHeight: 34,
    minWidth: 80,
    borderRadius: 999,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentButtonActive: {
    backgroundColor: '#EAFBF4',
    borderWidth: 1,
    borderColor: 'rgba(0, 208, 132, 0.55)',
  },
  segmentButtonText: {
    color: '#374151',
    fontSize: 12,
    fontWeight: '900',
  },
  infoCard: {
    borderWidth: 1,
    borderColor: '#D7DDE5',
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    padding: 14,
  },
  infoCardText: {
    color: '#667085',
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '600',
  },
  accountDivider: {
    height: 1,
    backgroundColor: '#E5E7EB',
  },
  logoutRow: {
    gap: 12,
  },
  actionsRow: {
    marginTop: 2,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  actionsRowLeft: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    gap: 10,
  },
  primaryButton: {
    minHeight: 42,
    paddingHorizontal: 18,
    borderRadius: 999,
    backgroundColor: '#00D084',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  pillButton: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillButtonText: {
    color: '#1F2937',
    fontSize: 13,
    fontWeight: '800',
  },
  stateCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#D7DDE5',
    backgroundColor: '#F5F7F8',
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stateText: {
    color: '#667085',
    fontSize: 14,
    fontWeight: '700',
  },
  errorCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#F3C78A',
    backgroundColor: '#FFF7ED',
    padding: 14,
    gap: 6,
  },
  errorTitle: {
    color: '#B45309',
    fontSize: 15,
    fontWeight: '900',
  },
  errorText: {
    color: '#92400E',
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '600',
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  pressed: {
    opacity: 0.84,
  },
});