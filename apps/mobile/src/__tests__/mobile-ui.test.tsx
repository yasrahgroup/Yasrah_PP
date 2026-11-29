import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import {
  getVisibleTabs,
  getDrawerSections,
  canPerformQc,
  canPerformPacking,
  canAccessInventory,
} from '../platform/authorization/role-access';
import { mapNotificationToRoute } from '../notifications/push-notifications';
import { SyncStatusBanner } from '../shared/components/SyncStatusBanner';
import { LoginScreen } from '../platform/authentication/LoginScreen';
import { StatusPill } from '../shared/components/StatusPill';
import { AppButton } from '../shared/components/ui/AppButton';
import { useAppStore } from '../shared/useAppStore';

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
  }),
}));

describe('Mobile Navigation, Auth, Design System & Sync UI', () => {
  it('enforces role-based tab and drawer visibility matching backend RBAC', () => {
    expect(getVisibleTabs('ADMIN')).toContain('records');
    expect(getVisibleTabs('MANAGER')).toContain('records');
    expect(getVisibleTabs('OPERATOR')).not.toContain('records');
    expect(getVisibleTabs('OPERATOR')).toContain('more');
    expect(canPerformQc('QC')).toBe(true);
    expect(canPerformQc('PACKING')).toBe(false);
    expect(canPerformPacking('PACKING')).toBe(true);
    expect(canAccessInventory('MANAGER')).toBe(true);
    expect(canAccessInventory('OPERATOR')).toBe(false);

    const operatorDrawer = getDrawerSections('OPERATOR');
    const operatorIds = operatorDrawer.flatMap((s) => s.items.map((i) => i.id));
    expect(operatorIds).toContain('scan');
    expect(operatorIds).toContain('handovers');
    expect(operatorIds).toContain('survey');
    expect(operatorIds).toContain('dispatch');
    expect(operatorIds).not.toContain('inventory');
  });

  it('maps push notification payloads to deep links', () => {
    expect(mapNotificationToRoute({ deep_link: 'yasrah-mes://workflows/123' })).toBe('/workflows/123');
    expect(mapNotificationToRoute({ entity_type: 'job_card', entity_id: 'jc-9' })).toBe('/workflows/jc-9');
    expect(mapNotificationToRoute({ entity_type: 'production_order', entity_id: 'ord-5' })).toBe('/orders/ord-5');
    expect(mapNotificationToRoute({ entity_type: 'rework_item' })).toBe('/qc');
    expect(mapNotificationToRoute({})).toBe('/(tabs)/notifications');
  });

  it('displays offline indicator and queued/conflict badges in SyncStatusBanner', () => {
    useAppStore.setState({
      isOnline: false,
      isSyncing: false,
      pendingCount: 3,
      conflictCount: 1,
      failedCount: 0,
      lastSyncAt: '2026-11-25T10:00:00Z',
    });

    const onOpenConflicts = jest.fn();
    const { getByText } = render(<SyncStatusBanner onOpenConflicts={onOpenConflicts} />);

    expect(getByText(/Offline Mode • 3 queued/)).toBeTruthy();
    const conflictBtn = getByText('1 Conflict');
    fireEvent.press(conflictBtn);
    expect(onOpenConflicts).toHaveBeenCalledTimes(1);
  });

  it('renders enterprise design system components cleanly', () => {
    const onPress = jest.fn();
    const { getByText } = render(
      <>
        <StatusPill label="IN_PRODUCTION" />
        <AppButton title="Release Job Card" onPress={onPress} />
      </>
    );
    expect(getByText('IN_PRODUCTION')).toBeTruthy();
    fireEvent.press(getByText('Release Job Card'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('validates empty login credentials before calling API', async () => {
    const loginSpy = jest.fn();
    useAppStore.setState({ login: loginSpy } as never);

    const { getByText } = render(<LoginScreen />);
    fireEvent.press(getByText('Sign In'));

    await waitFor(() => {
      expect(getByText('Username is required')).toBeTruthy();
    });
    expect(loginSpy).not.toHaveBeenCalled();
  });
});
