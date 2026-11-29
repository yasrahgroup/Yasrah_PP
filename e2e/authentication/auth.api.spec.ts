import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';

test.describe('Authentication & Session Security (API)', () => {
  test('successful login returns access and refresh tokens and /me profile', async ({ api }) => {
    const session = await api.login(E2E_ENV.users.owner);
    expect(session.accessToken).toBeTruthy();
    expect(session.refreshToken).toBeTruthy();
    expect(session.role).toBe('COMPANY_OWNER');
    expect(session.tenantId).toBe(E2E_ENV.tenants.defaultId);
  });

  test('rejects invalid password and unknown user with 401', async ({ request }) => {
    const badPass = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/login`, {
      data: { username: E2E_ENV.users.owner, password: 'WrongPassword!999' },
    });
    expect(badPass.status()).toBe(401);

    const unknownUser = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/login`, {
      data: { username: 'non_existent_user_xyz', password: E2E_ENV.defaultPassword },
    });
    expect(unknownUser.status()).toBe(401);
  });

  test('rejects disabled user account login', async ({ request }) => {
    const res = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/login`, {
      data: { username: E2E_ENV.users.disabled, password: E2E_ENV.defaultPassword },
    });
    expect([401, 403]).toContain(res.status());
  });

  test('rejects login for suspended tenant', async ({ request }) => {
    const res = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/login`, {
      data: { username: E2E_ENV.users.suspendedAdmin, password: E2E_ENV.defaultPassword },
    });
    expect([401, 403]).toContain(res.status());
  });

  test('refresh token rotation invalidates previous refresh token and reuse revokes active session', async ({
    request,
    api,
  }) => {
    const session = await api.login(E2E_ENV.users.salesManager, E2E_ENV.defaultPassword, 'e2e-rot');

    const rotateRes = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/refresh`, {
      data: { refresh_token: session.refreshToken },
    });
    expect(rotateRes.status()).toBe(200);
    const rotated = await rotateRes.json();
    expect(rotated.refresh_token).toBeTruthy();
    expect(rotated.refresh_token).not.toBe(session.refreshToken);

    // Reuse of old refresh token must fail and revoke active tokens
    const reuseRes = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/refresh`, {
      data: { refresh_token: session.refreshToken },
    });
    expect(reuseRes.status()).toBe(401);

    // Rotated token should now also be revoked because reuse was detected
    const afterReuseRes = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/refresh`, {
      data: { refresh_token: rotated.refresh_token },
    });
    expect(afterReuseRes.status()).toBe(401);
  });

  test('logout revokes refresh token and unauthenticated API calls are rejected', async ({ request, api }) => {
    const unauth = await request.get(`${E2E_ENV.apiUrl}/api/v1/auth/me`);
    expect([401, 403]).toContain(unauth.status());

    const session = await api.login(E2E_ENV.users.estimator);
    const logoutRes = await api.post('/api/v1/auth/logout', session.accessToken, {
      refresh_token: session.refreshToken,
    });
    expect(logoutRes.status()).toBe(200);

    const refreshAfterLogout = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/refresh`, {
      data: { refresh_token: session.refreshToken },
    });
    expect(refreshAfterLogout.status()).toBe(401);
  });

  test('rejects tampered/invalid JWT access token', async ({ request }) => {
    const res = await request.get(`${E2E_ENV.apiUrl}/api/v1/auth/me`, {
      headers: { Authorization: 'Bearer invalid.jwt.token' },
    });
    expect([401, 403]).toContain(res.status());
  });
});
