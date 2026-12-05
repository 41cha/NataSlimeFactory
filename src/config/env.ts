import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  PUBLIC_BASE_URL: z.string().url().default('http://localhost:3000'),

  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/slime_factory'),

  TELEGRAM_BOT_TOKEN: z.string().default(''),
  TELEGRAM_BOT_MODE: z.enum(['polling', 'webhook']).default('polling'),
  TELEGRAM_WEBHOOK_SECRET: z.string().default('dev-webhook-secret'),
  ADMIN_TELEGRAM_IDS: z.string().default(''),
  SUPPORT_CONTACT: z.string().default('@slime_factory_support'),

  PAYMENT_PROVIDER: z.enum(['monobank', 'mock']).default('mock'),
  MONOBANK_TOKEN: z.string().default(''),
  MONOBANK_API_URL: z.string().url().default('https://api.monobank.ua'),

  ADMIN_USERNAME: z.string().default('admin'),
  ADMIN_PASSWORD: z.string().min(4).default('admin1234'),
  ADMIN_JWT_SECRET: z.string().min(8).default('dev-admin-jwt-secret-change-me'),
});

export type AppConfig = z.infer<typeof envSchema> & {
  adminTelegramIdList: number[];
};

export function loadConfig(overrides: Partial<NodeJS.ProcessEnv> = {}): AppConfig {
  const parsed = envSchema.parse({ ...process.env, ...overrides });
  const adminTelegramIdList = parsed.ADMIN_TELEGRAM_IDS.split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => Number(s))
    .filter((n) => Number.isSafeInteger(n) && n > 0);

  return {
    ...parsed,
    adminTelegramIdList,
  };
}

export const config = loadConfig();
