import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { Colors, Radii, Spacing, TouchTarget, Typography } from '../../tokens';

interface AppInputProps extends TextInputProps {
  label: string;
  required?: boolean;
  error?: string | null;
  helperText?: string;
}

export function AppInput({
  label,
  required = false,
  error,
  helperText,
  style,
  onFocus,
  onBlur,
  ...rest
}: AppInputProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>
        {label}
        {required ? <Text style={styles.required}> *</Text> : null}
      </Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={Colors.textDisabled}
        style={[
          styles.input,
          focused && styles.focused,
          Boolean(error) && styles.errorBorder,
          rest.multiline && styles.multiline,
          style,
        ]}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        {...rest}
      />
      {error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: Spacing.xs,
  },
  label: {
    ...Typography.label,
    color: Colors.textPrimary,
  },
  required: {
    color: Colors.dangerText,
  },
  input: {
    backgroundColor: Colors.bgSurface,
    borderWidth: 1,
    borderColor: Colors.borderDefault,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
    minHeight: TouchTarget.minHeight,
    color: Colors.textPrimary,
    ...Typography.bodyMd,
  },
  multiline: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  focused: {
    borderColor: Colors.borderFocus,
    borderWidth: 1.5,
  },
  errorBorder: {
    borderColor: Colors.borderError,
  },
  errorText: {
    ...Typography.caption,
    color: Colors.dangerText,
  },
  helperText: {
    ...Typography.caption,
    color: Colors.textMuted,
  },
});
