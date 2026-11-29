import { APIRequestContext, expect } from '@playwright/test';
import { E2E_ENV } from '../config/env';

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  username: string;
  role: string;
  tenantId: string | null;
  userId: string;
}

export class ApiHelper {
  constructor(private readonly request: APIRequestContext) {}

  async login(
    username: string,
    password: string = E2E_ENV.defaultPassword,
    deviceId = 'e2e-runner'
  ): Promise<AuthSession> {
    const res = await this.request.post(`${E2E_ENV.apiUrl}/api/v1/auth/login`, {
      data: { username, password, device_id: deviceId },
    });
    expect(res.status(), `Expected login to succeed for ${username}`).toBe(200);
    const body = await res.json();
    const meRes = await this.request.get(`${E2E_ENV.apiUrl}/api/v1/auth/me`, {
      headers: { Authorization: `Bearer ${body.access_token}` },
    });
    expect(meRes.status()).toBe(200);
    const me = await meRes.json();
    return {
      accessToken: body.access_token,
      refreshToken: body.refresh_token,
      username: me.username,
      role: me.role,
      tenantId: me.tenant_id ?? null,
      userId: me.id,
    };
  }

  authHeaders(token: string, extra: Record<string, string> = {}): Record<string, string> {
    return {
      Authorization: `Bearer ${token}`,
      ...extra,
    };
  }

  async get(path: string, token: string, extraHeaders: Record<string, string> = {}) {
    return this.request.get(`${E2E_ENV.apiUrl}${path}`, {
      headers: this.authHeaders(token, extraHeaders),
    });
  }

  async post(path: string, token: string, data?: unknown, extraHeaders: Record<string, string> = {}) {
    return this.request.post(`${E2E_ENV.apiUrl}${path}`, {
      headers: this.authHeaders(token, extraHeaders),
      data,
    });
  }

  async put(path: string, token: string, data?: unknown, extraHeaders: Record<string, string> = {}) {
    return this.request.put(`${E2E_ENV.apiUrl}${path}`, {
      headers: this.authHeaders(token, extraHeaders),
      data,
    });
  }

  async patch(path: string, token: string, data?: unknown, extraHeaders: Record<string, string> = {}) {
    return this.request.patch(`${E2E_ENV.apiUrl}${path}`, {
      headers: this.authHeaders(token, extraHeaders),
      data,
    });
  }

  async delete(path: string, token: string, extraHeaders: Record<string, string> = {}) {
    return this.request.delete(`${E2E_ENV.apiUrl}${path}`, {
      headers: this.authHeaders(token, extraHeaders),
    });
  }
}
