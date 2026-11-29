import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { getDrawerSections } from '../../src/platform/authorization/role-access';
import { useAppStore } from '../../src/shared/useAppStore';
import { AppCard } from '../../src/shared/components/ui';
import { Colors, Radii, Spacing, Typography } from '../../src/shared/tokens';

export default function ModulesHubScreen() {
  const router = useRouter();
  const user = useAppStore((s) => s.user);
  const sections = getDrawerSections(user?.role);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.headerBanner}>
        <Text style={styles.title}>Enterprise Modules</Text>
        <Text style={styles.subtitle}>
          Signed in as {user?.full_name ?? user?.username} ({user?.role ?? 'OPERATOR'})
        </Text>
      </View>

      {sections.map((section) => (
        <View key={section.title} style={styles.section}>
          <Text style={styles.sectionTitle}>{section.title}</Text>
          <AppCard style={styles.card}>
            {section.items.map((item, idx) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.row,
                  idx < section.items.length - 1 && styles.rowBorder,
                  pressed && styles.rowPressed,
                ]}
                onPress={() => router.push(item.route as Href)}
              >
                <View style={styles.iconBox}>
                  <Ionicons
                    name={item.icon as keyof typeof Ionicons.glyphMap}
                    size={20}
                    color={Colors.brandPrimary}
                  />
                </View>
                <Text style={styles.rowLabel}>{item.label}</Text>
                <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
              </Pressable>
            ))}
          </AppCard>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgPrimary },
  content: { padding: Spacing.lg, gap: Spacing.lg, paddingBottom: Spacing.xxxl },
  headerBanner: {
    backgroundColor: Colors.navyBg,
    padding: Spacing.lg,
    borderRadius: Radii.lg,
    gap: Spacing.xs,
  },
  title: { ...Typography.headingLg, color: Colors.navyTextPrimary },
  subtitle: { ...Typography.bodySm, color: Colors.navyTextSecondary },
  section: { gap: Spacing.sm },
  sectionTitle: {
    ...Typography.caption,
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    paddingHorizontal: Spacing.xs,
  },
  card: { padding: 0, overflow: 'hidden', gap: 0 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md + 2,
    minHeight: 52,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  rowPressed: {
    backgroundColor: Colors.bgSurfaceHover,
  },
  iconBox: {
    width: 36,
    height: 36,
    borderRadius: Radii.md,
    backgroundColor: Colors.brandPrimaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: {
    flex: 1,
    ...Typography.bodyMd,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
});
