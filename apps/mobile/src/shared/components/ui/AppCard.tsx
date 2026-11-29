import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Colors, Radii, Shadows, Spacing } from '../../tokens';

interface AppCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  elevated?: boolean;
  tone?: 'default' | 'info' | 'warning' | 'danger' | 'success';
}

const TONE_BORDERS = {
  default: Colors.borderDefault,
  info: Colors.infoBorder,
  warning: Colors.warningBorder,
  danger: Colors.dangerBorder,
  success: Colors.successBorder,
} as const;

export function AppCard({ children, style, elevated = false, tone = 'default' }: AppCardProps) {
  return (
    <View
      style={[
        styles.card,
        { borderColor: TONE_BORDERS[tone] },
        elevated && Shadows.card,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.bgSurface,
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
});
