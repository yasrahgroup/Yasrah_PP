import { z } from 'zod';

export const appEnvironmentSchema = z.enum(['development', 'staging', 'production', 'test']);
export type AppEnvironment = z.infer<typeof appEnvironmentSchema>;

export const webEnvSchema = z.object({
  VITE_API_URL: z.string().url().default('http://localhost:8000'),
  VITE_APP_ENV: appEnvironmentSchema.default('development'),
  VITE_DEFAULT_TENANT_ID: z.string().uuid().optional(),
});
export type WebEnvConfig = z.infer<typeof webEnvSchema>;

export const mobileEnvSchema = z.object({
  EXPO_PUBLIC_API_URL: z.string().url().default('http://10.0.2.2:8000'),
  EXPO_PUBLIC_APP_ENV: appEnvironmentSchema.default('development'),
  EXPO_PUBLIC_DEFAULT_TENANT_ID: z.string().uuid().optional(),
});
export type MobileEnvConfig = z.infer<typeof mobileEnvSchema>;

export const apiContractHeaderSchema = z.object({
  TENANT_HEADER: z.literal('X-Tenant-Id'),
  CORRELATION_HEADER: z.literal('X-Correlation-Id'),
  IDEMPOTENCY_HEADER: z.literal('X-Idempotency-Key'),
  DEVICE_HEADER: z.literal('X-Device-Id'),
});

export const API_CONTRACT_HEADERS = {
  TENANT_HEADER: 'X-Tenant-Id',
  CORRELATION_HEADER: 'X-Correlation-Id',
  IDEMPOTENCY_HEADER: 'X-Idempotency-Key',
  DEVICE_HEADER: 'X-Device-Id',
} as const;

export function parseEnv<T extends z.ZodTypeAny>(schema: T, raw: Record<string, unknown>): z.infer<T> {
  return schema.parse(raw);
}
