import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDrawerSections } from '../../platform/authorization/role-access';
import { useAppStore } from '../useAppStore';
import { Colors, Radii, Spacing, Typography } from '../tokens';
import { StatusPill } from './StatusPill';

interface EnterpriseDrawerProps {
  visible: boolean;
  onClose: () => void;
}

export function EnterpriseDrawer({ visible, onClose }: EnterpriseDrawerProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAppStore((s) => s.user);
  const isOnline = useAppStore((s) => s.isOnline);
  const pendingCount = useAppStore((s) => s.pendingCount);
  const sections = getDrawerSections(user?.role);

  const navigateTo = (route: string) => {
    onClose();
    router.push(route as Href);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.drawer, { paddingTop: insets.top + Spacing.lg, paddingBottom: insets.bottom + Spacing.lg }]}>
          <View style={styles.brandRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.brandTitle}>YasrahPP</Text>
              <Text style={styles.brandSub}>Glass Manufacturing MES</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={24} color={Colors.navyTextSecondary} />
            </Pressable>
          </View>

          <View style={styles.userCard}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {(user?.full_name ?? user?.username ?? 'U').slice(0, 2).toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.userName} numberOfLines={1}>
                {user?.full_name ?? user?.username ?? 'User'}
              </Text>
              <Text style={styles.userRole}>{user?.role ?? 'OPERATOR'}</Text>
            </View>
            <StatusPill label={isOnline ? 'Online' : `Offline (${pendingCount})`} tone={isOnline ? 'success' : 'warning'} />
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
            {sections.map((section) => (
              <View key={section.title} style={styles.section}>
                <Text style={styles.sectionTitle}>{section.title}</Text>
                {section.items.map((item) => (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.navItem, pressed && styles.navItemPressed]}
                    onPress={() => navigateTo(item.route)}
                  >
                    <Ionicons name={item.icon as keyof typeof Ionicons.glyphMap} size={20} color={Colors.navyAccent} />
                    <Text style={styles.navLabel}>{item.label}</Text>
                    <Ionicons name="chevron-forward" size={16} color={Colors.navyTextMuted} />
                  </Pressable>
                ))}
              </View>
            ))}
          </ScrollView>
        </View>
        <Pressable style={styles.backdrop} onPress={onClose} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: Colors.bgBackdrop,
  },
  drawer: {
    width: '82%',
    maxWidth: 340,
    backgroundColor: Colors.navyBg,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.lg,
  },
  backdrop: {
    flex: 1,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
    paddingBottom: Spacing.md,
  },
  brandTitle: {
    ...Typography.displayMd,
    color: Colors.navyTextPrimary,
  },
  brandSub: {
    ...Typography.caption,
    color: Colors.navyTextSecondary,
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    backgroundColor: Colors.navyBgHover,
    padding: Spacing.md,
    borderRadius: Radii.lg,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.brandPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    ...Typography.headingSm,
    color: Colors.textInverse,
  },
  userName: {
    ...Typography.headingSm,
    color: Colors.navyTextPrimary,
  },
  userRole: {
    ...Typography.caption,
    color: Colors.navyTextSecondary,
  },
  scrollContent: {
    gap: Spacing.lg,
    paddingBottom: Spacing.xl,
  },
  section: {
    gap: Spacing.xs,
  },
  sectionTitle: {
    ...Typography.caption,
    color: Colors.navyTextMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: Spacing.xs,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderRadius: Radii.md,
    minHeight: 44,
  },
  navItemPressed: {
    backgroundColor: Colors.navyBgActive,
  },
  navLabel: {
    flex: 1,
    ...Typography.bodyMd,
    fontWeight: '600',
    color: Colors.navyTextPrimary,
  },
});
