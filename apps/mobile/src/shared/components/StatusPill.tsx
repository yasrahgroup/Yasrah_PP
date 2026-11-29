import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Colors, Radii, Typography } from '../tokens';

interface StatusPillProps {
  label: string;
  tone?: 'info' | 'success' | 'warning' | 'danger' | 'neutral';
}

const TONE_MAP = {
  info: { bg: Colors.infoBg, text: Colors.infoText, border: Colors.infoBorder },
  success: { bg: Colors.successBg, text: Colors.successText, border: Colors.successBorder },
  warning: { bg: Colors.warningBg, text: Colors.warningText, border: Colors.warningBorder },
  danger: { bg: Colors.dangerBg, text: Colors.dangerText, border: Colors.dangerBorder },
  neutral: { bg: Colors.neutralBg, text: Colors.neutralText, border: Colors.neutralBorder },
} as const;

export function toneForStatus(status?: string | null): StatusPillProps['tone'] {
  const s = (status ?? '').toUpperCase();
  if (s === 'COMPLETED' || s === 'RELEASED' || s === 'APPLIED' || s === 'RESOLVED') return 'success';
  if (s === 'IN_PRODUCTION' || s === 'IN_PROGRESS' || s === 'OPEN' || s === 'READY_FOR_JOB_CARD') return 'info';
  if (s === 'REWORK_REQUIRED' || s === 'CONFLICT' || s === 'DRAFT' || s === 'ON_HOLD') return 'warning';
  if (s === 'FAILED' || s === 'REJECTED' || s === 'LOCKED' || s === 'SCRAPPED' || s === 'CANCELLED') return 'danger';
  return 'neutral';
}

export function StatusPill({ label, tone }: StatusPillProps) {
  const colors = TONE_MAP[tone ?? toneForStatus(label) ?? 'neutral'];
  return (
    <View style={[styles.pill, { backgroundColor: colors.bg, borderColor: colors.border }]}>
      <Text style={[styles.text, { color: colors.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.full,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  text: {
    ...Typography.caption,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});
