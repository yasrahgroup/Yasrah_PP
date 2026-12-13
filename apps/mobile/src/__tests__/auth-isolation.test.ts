import React from 'react';
import { render, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

const mockGetDatabase = jest.fn();
const mockResetDatabaseForLogout = jest.fn();
const mockLogin = jest.fn();
const mockLogout = jest.fn();
const mockMe = jest.fn();
const mockRegisterDevice = jest.fn();
const mockUnregisterDevice = jest.fn();
const mockSyncNow = jest.fn();

jest.mock('../database/client', () => ({
  getDatabase: (...args: unknown[]) => mockGetDatabase(...args),
  resetDatabaseForLogout: (...args: unknown[]) => mockResetDatabaseForLogout(...args),
}));

jest.mock('../database/repositories/metadata-repository', () => ({
  metadataRepository: {
    getLastSyncAt: jest.fn().mockResolvedValue(null),
  },
}));

jest.mock('../offline-sync/queue/queue-manager', () => ({
  queueManager: {
    getCounts: jest.fn().mockResolvedValue({ pending: 0, conflicts: 0, failed: 0 }),
  },
}));

jest.mock('../offline-sync/engine/sync-manager', () => ({
  syncManager: {
    subscribe: jest.fn(() => () => {}),
    syncNow: (...args: unknown[]) => mockSyncNow(...args),
    startAutoSync: jest.fn(() => () => {}),
  },
}));

jest.mock('../notifications/push-notifications', () => ({
  pushNotificationsService: {
    registerDevice: (...args: unknown[]) => mockRegisterDevice(...args),
    unregisterCurrentDevice: (...args: unknown[]) => mockUnregisterDevice(...args),
  },
}));

jest.mock('../security/secure-storage', () => ({
  secureStorage: {
    getOrCreateDeviceId: jest.fn().mockResolvedValue('mobile-device-1'),
    setTokens: jest.fn().mockResolvedValue(undefined),
    setUser: jest.fn().mockResolvedValue(undefined),
    getAccessToken: jest.fn().mockResolvedValue('stored-access-token'),
    getRefreshToken: jest.fn().mockResolvedValue('stored-refresh-token'),
    getUser: jest.fn().mockResolvedValue({
      id: 'user-1',
      username: 'operator1',
      full_name: 'Operator One',
      role: 'OPERATOR',
      active: true,
      created_at: '2026-01-01T00:00:00Z',
    }),
    clearSession: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('../api/client', () => ({
  registerUnauthorizedHandler: jest.fn(),
  mesApi: {
    auth: {
      login: (...args: unknown[]) => mockLogin(...args),
      logout: (...args: unknown[]) => mockLogout(...args),
      me: (...args: unknown[]) => mockMe(...args),
    },
  },
}));

import { useAppStore } from '../shared/useAppStore';
import { MobilePermissionProvider, useMobilePermissions } from '../platform/authorization/PermissionContext';

describe('Mobile Authentication & Module Failure-Isolation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useAppStore.setState({ user: null, isAuthenticated: false, isRestoring: false });
    mockResetDatabaseForLogout.mockResolvedValue(undefined);
    mockLogout.mockResolvedValue({ data: { message: 'ok' } });
    mockRegisterDevice.mockResolvedValue(undefined);
    mockUnregisterDevice.mockResolvedValue(undefined);
    mockSyncNow.mockResolvedValue(undefined);
  });

  it('completes login even when SQLite database, push notifications, and offline sync fail', async () => {
    mockGetDatabase.mockRejectedValue(new Error('SQLite disk I/O error'));
    mockRegisterDevice.mockRejectedValue(new Error('Push registration failed'));
    mockSyncNow.mockRejectedValue(new Error('Sync engine offline'));
    mockLogin.mockResolvedValue({
      data: {
        access_token: 'jwt-access',
        refresh_token: 'jwt-refresh',
        token_type: 'bearer',
        expires_in: 3600,
        user: {
          id: 'user-1',
          username: 'operator1',
          full_name: 'Operator One',
          role: 'OPERATOR',
          active: true,
          created_at: '2026-01-01T00:00:00Z',
        },
      },
    });

    await expect(useAppStore.getState().login('operator1', 'Secret123!')).resolves.toBeUndefined();
    expect(useAppStore.getState().isAuthenticated).toBe(true);
    expect(useAppStore.getState().user?.username).toBe('operator1');
  });

  it('completes logout cleanly even when push unregister and SQLite reset throw', async () => {
    useAppStore.setState({
      isAuthenticated: true,
      user: {
        id: 'user-1',
        username: 'operator1',
        full_name: 'Operator One',
        role: 'OPERATOR',
        active: true,
        created_at: '2026-01-01T00:00:00Z',
      },
    });
    mockUnregisterDevice.mockRejectedValue(new Error('Notification service unavailable'));
    mockResetDatabaseForLogout.mockRejectedValue(new Error('SQLite locked'));

    await expect(useAppStore.getState().logout()).resolves.toBeUndefined();
    expect(useAppStore.getState().isAuthenticated).toBe(false);
    expect(useAppStore.getState().user).toBeNull();
    expect(mockLogout).toHaveBeenCalledWith('stored-refresh-token');
  });

  it('fails closed on permissions and NONE/BRANCH scopes when /auth/me fails without breaking authentication', async () => {
    useAppStore.setState({
      isAuthenticated: true,
      user: {
        id: 'user-1',
        username: 'operator1',
        full_name: 'Operator One',
        role: 'OPERATOR',
        active: true,
        created_at: '2026-01-01T00:00:00Z',
      },
    });
    mockMe.mockRejectedValue(new Error('Authz endpoint unavailable'));

    function PermissionProbe() {
      const { isDegraded, hasPermission, hasAllPermissions, canAccessRecord } = useMobilePermissions();
      return (
        <>
          <Text testID="degraded">{String(isDegraded)}</Text>
          <Text testID="perm">{String(hasPermission('PRODUCTION.READ'))}</Text>
          <Text testID="all-empty">{String(hasAllPermissions([]))}</Text>
          <Text testID="scope-none">{String(canAccessRecord('NONE'))}</Text>
        </>
      );
    }

    const screen = render(
      <MobilePermissionProvider>
        <PermissionProbe />
      </MobilePermissionProvider>
    );

    await waitFor(() => expect(screen.getByTestId('degraded').props.children).toBe('true'));
    expect(screen.getByTestId('perm').props.children).toBe('false');
    expect(screen.getByTestId('all-empty').props.children).toBe('false');
    expect(screen.getByTestId('scope-none').props.children).toBe('false');
    expect(useAppStore.getState().isAuthenticated).toBe(true);
  });
});
