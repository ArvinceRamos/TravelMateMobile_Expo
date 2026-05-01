import React, { ReactElement, useEffect, useMemo, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  RefreshControlProps,
  ScrollView,
  StyleProp,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function KeyboardResponsiveScrollView({
  children,
  contentContainerStyle,
  keyboardVerticalOffset = 0,
  bottomSpacing = 0,
  centerContentWhenKeyboardHidden = false,
  style,
  showsVerticalScrollIndicator = false,
  refreshControl,
}: {
  children: React.ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
  keyboardVerticalOffset?: number;
  bottomSpacing?: number;
  centerContentWhenKeyboardHidden?: boolean;
  style?: StyleProp<ViewStyle>;
  showsVerticalScrollIndicator?: boolean;
  refreshControl?: ReactElement<RefreshControlProps>;
}) {
  const insets = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const resolvedContentStyle = useMemo(
    () => [
      styles.content,
      centerContentWhenKeyboardHidden && !keyboardVisible ? styles.centered : styles.topAligned,
      { paddingBottom: insets.bottom + bottomSpacing },
      contentContainerStyle,
    ],
    [bottomSpacing, centerContentWhenKeyboardHidden, contentContainerStyle, insets.bottom, keyboardVisible],
  );

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={keyboardVerticalOffset}
    >
      <ScrollView
        style={[styles.flex, style]}
        contentContainerStyle={resolvedContentStyle}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        contentInsetAdjustmentBehavior="always"
        showsVerticalScrollIndicator={showsVerticalScrollIndicator}
        refreshControl={refreshControl}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
  },
  centered: {
    justifyContent: 'center',
  },
  topAligned: {
    justifyContent: 'flex-start',
  },
});