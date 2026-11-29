import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Colors, Radii } from '../../tokens';

interface ProgressBarProps {
  progressPct: number;
  color?: string;
  height?: number;
}

export function ProgressBar({
  progressPct,
  color = Colors.brandPrimary,
  height = 8,
}: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, progressPct));
  return (
    <View style={[styles.track, { height }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: clamped }}>
      <View style={[styles.fill, { width: `${clamped}%`, backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    backgroundColor: Colors.neutralBg,
    borderRadius: Radii.full,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: Radii.full,
  },
});
