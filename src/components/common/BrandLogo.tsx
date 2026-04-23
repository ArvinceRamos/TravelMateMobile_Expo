import React from 'react';
import { Image, StyleSheet, Text, View, type TextStyle, type ViewStyle } from 'react-native';
import { theme } from '../../config/theme';

export type BrandLogoSize = 'sm' | 'md' | 'lg' | 'xl';

const SIZE_MAP: Record<BrandLogoSize, number> = {
  sm: 18, md: 22, lg: 26, xl: 34,
};

const ICON_SIZE_MAP: Record<BrandLogoSize, number> = {
  sm: 22, md: 28, lg: 34, xl: 44,
};

export default function BrandLogo({
  size = 'md', style, icon = false, containerStyle,
}: { size?: BrandLogoSize; style?: TextStyle; icon?: boolean; containerStyle?: ViewStyle }) {
  const fontSize = SIZE_MAP[size];
  const iconSize = ICON_SIZE_MAP[size];
  const textNode = (
    <Text style={[styles.base, { fontSize }, style]} allowFontScaling={false}>
      Travelmate<Text style={styles.accent}> AI</Text>
    </Text>
  );
  if (!icon) return textNode;
  return (
    <View style={[styles.row, containerStyle]}>
      <Image
        source={require('../../../assets/images/travelmate-logo.png')}
        style={{ width: iconSize, height: iconSize }}
        resizeMode="contain"
        accessibilityIgnoresInvertColors
      />
      {textNode}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { color: theme.colors.text, fontWeight: '800', letterSpacing: -0.4 },
  accent: { color: '#00FA9A', fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});