import { parseEnv, webEnvSchema } from '@yasrah/configuration';

export const webEnv = parseEnv(webEnvSchema, {
  VITE_API_URL: import.meta.env.VITE_API_URL || 'http://localhost:8000',
  VITE_APP_ENV: import.meta.env.MODE === 'production' ? 'production' : 'development',
});
