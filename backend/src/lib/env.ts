import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  HOST: z.string().default('0.0.0.0'),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  UPSTASH_REDIS_REST_URL: z.string().url().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
  AUTH_SECRET: z
    .string()
    .min(16)
    .refine(
      (val) => val !== 'replace-with-a-32-plus-char-random-secret',
      'Replace placeholder AUTH_SECRET with a generated random secret',
    )
    .optional(),
  CORS_ORIGINS: z.string().optional(),
  DRIVER_PING_TTL_SECONDS: z.coerce.number().int().positive().default(60),
  PASSENGER_GEO_RADIUS_METERS: z.coerce.number().positive().default(50),
  BATCH_FLUSH_INTERVAL_MS: z.coerce.number().int().positive().default(15000),
});

const parsed = envSchema.safeParse(process.env);

const envDetails = !parsed.success
  ? parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ')
  : null;

if (!parsed.success && process.env.VERCEL !== '1') {
  throw new Error(`Invalid backend environment configuration: ${envDetails}`);
}

export const envConfigError: string | null = envDetails;

export const env = parsed.success
  ? parsed.data
  : {
      NODE_ENV: 'production' as const,
      PORT: 4000,
      HOST: '0.0.0.0',
      LOG_LEVEL: 'info' as const,
      DATABASE_URL: process.env.DATABASE_URL ?? '',
      UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
      UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
      AUTH_SECRET: process.env.AUTH_SECRET,
      CORS_ORIGINS: process.env.CORS_ORIGINS,
      DRIVER_PING_TTL_SECONDS: 60,
      PASSENGER_GEO_RADIUS_METERS: 50,
      BATCH_FLUSH_INTERVAL_MS: 15000,
    };

export const hasUpstashCredentials = Boolean(
  env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN
);
