import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Colors, Radii, Spacing, TouchTarget, Typography } from '../../tokens';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'success' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface AppButtonProps extends Omit<PressableProps, 'style'> {
  title: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

const VARIANT_STYLES = {
  primary: {
    bg: Colors.brandPrimary,
    border: Colors.brandPrimary,
    text: Colors.textInverse,
  },
  secondary: {
    bg: Colors.navyBg,
    border: Colors.navyBg,
    text: Colors.textInverse,
  },
  outline: {
    bg: Colors.bgSurface,
    border: Colors.borderStrong,
    text: Colors.textPrimary,
  },
  danger: {
    bg: Colors.dangerText,
    border: Colors.dangerText,
    text: Colors.textInverse,
  },
  success: {
    bg: Colors.successText,
    border: Colors.successText,
    text: Colors.textInverse,
  },
  ghost: {
    bg: 'transparent',
    border: 'transparent',
    text: Colors.brandPrimary,
  },
} as const;

export function AppButton({
  title,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  icon,
  style,
  ...rest
}: AppButtonProps) {
  const palette = VARIANT_STYLES[variant];
  const isDisabled = Boolean(disabled || loading);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.base,
        size === 'sm' ? styles.sm : size === 'lg' ? styles.lg : styles.md,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          opacity: isDisabled ? 0.55 : pressed ? 0.85 : 1,
        },
        style,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator size="small" color={palette.text} />
      ) : (
        <>
          {icon}
          <Text
            style={[
              styles.text,
              size === 'sm' && styles.textSm,
              { color: palette.text },
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    borderRadius: Radii.md,
    borderWidth: 1,
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing.lg,
  },
  sm: {
    minHeight: 38,
    paddingHorizontal: Spacing.md,
  },
  md: {
    minHeight: TouchTarget.minHeight,
    paddingHorizontal: Spacing.lg,
  },
  lg: {
    minHeight: TouchTarget.comfortableHeight,
    paddingHorizontal: Spacing.xl,
  },
  text: {
    ...Typography.headingSm,
  },
  textSm: {
    fontSize: 12,
    lineHeight: 16,
  },
});
