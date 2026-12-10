import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

import { env, hasUpstashCredentials } from '../src/lib/env.ts';

/**
 * Minimal in-memory Redis fallback used ONLY when UPSTASH_REDIS_REST_URL and
 * UPSTASH_REDIS_REST_TOKEN are not yet configured in `.env`.
 */
class InMemoryRedisFallback {
  private readonly kv = new Map<string, { value: unknown; expiresAt: number | null }>();
  private readonly hashes = new Map<string, Map<string, unknown>>();
  private readonly lists = new Map<string, string[]>();
  private readonly zsets = new Map<string, Map<string, number>>();
  private readonly geo = new Map<string, Map<string, { longitude: number; latitude: number }>>();

  private isExpired(entry: { expiresAt: number | null } | undefined): boolean {
    return Boolean(entry && entry.expiresAt !== null && Date.now() >= entry.expiresAt);
  }

  async set(key: string, value: unknown, opts?: { ex?: number; px?: number }): Promise<'OK'> {
    const ttlMs = opts?.px ?? (opts?.ex ? opts.ex * 1000 : null);
    this.kv.set(key, {
      value,
      expiresAt: ttlMs !== null ? Date.now() + ttlMs : null,
    });
    return 'OK';
  }

  async get<T = unknown>(key: string): Promise<T | null> {
    const entry = this.kv.get(key);
    if (!entry || this.isExpired(entry)) {
      this.kv.delete(key);
      return null;
    }
    return entry.value as T;
  }

  async del(...keys: string[]): Promise<number> {
    let count = 0;
    for (const k of keys) {
      if (this.kv.delete(k)) count += 1;
      if (this.hashes.delete(k)) count += 1;
      if (this.lists.delete(k)) count += 1;
      if (this.zsets.delete(k)) count += 1;
      if (this.geo.delete(k)) count += 1;
    }
    return count;
  }

  async ttl(key: string): Promise<number> {
    const entry = this.kv.get(key);
    if (!entry) return -2;
    if (entry.expiresAt === null) return -1;
    const rem = Math.ceil((entry.expiresAt - Date.now()) / 1000);
    if (rem <= 0) {
      this.kv.delete(key);
      return -2;
    }
    return rem;
  }

  async expire(key: string, seconds: number): Promise<0 | 1> {
    const entry = this.kv.get(key);
    if (!entry) return 0;
    entry.expiresAt = Date.now() + seconds * 1000;
    return 1;
  }

  async hset(key: string, obj: Record<string, unknown>): Promise<number> {
    let map = this.hashes.get(key);
    if (!map) {
      map = new Map();
      this.hashes.set(key, map);
    }
    let added = 0;
    for (const [k, v] of Object.entries(obj)) {
      if (!map.has(k)) added += 1;
      map.set(k, v);
    }
    return added;
  }

  async hgetall<T extends Record<string, unknown> = Record<string, unknown>>(
    key: string
  ): Promise<T | null> {
    const map = this.hashes.get(key);
    if (!map || map.size === 0) return null;
    return Object.fromEntries(map.entries()) as T;
  }

  async rpush(key: string, ...elements: string[]): Promise<number> {
    const arr = this.lists.get(key) ?? [];
    arr.push(...elements);
    this.lists.set(key, arr);
    return arr.length;
  }

  async lrange(key: string, start: number, stop: number): Promise<string[]> {
    const arr = this.lists.get(key) ?? [];
    const end = stop < 0 ? arr.length + stop + 1 : stop + 1;
    return arr.slice(Math.max(0, start), end);
  }

  async ltrim(key: string, start: number, stop: number): Promise<'OK'> {
    const arr = this.lists.get(key) ?? [];
    const end = stop < 0 ? arr.length + stop + 1 : stop + 1;
    const sliced = arr.slice(Math.max(0, start), end);
    if (sliced.length === 0) this.lists.delete(key);
    else this.lists.set(key, sliced);
    return 'OK';
  }

  async zadd(
    key: string,
    scoreMember: { score: number; member: string }
  ): Promise<number> {
    let set = this.zsets.get(key);
    if (!set) {
      set = new Map();
      this.zsets.set(key, set);
    }
    const isNew = !set.has(scoreMember.member);
    set.set(scoreMember.member, scoreMember.score);
    return isNew ? 1 : 0;
  }

  async zrem(key: string, ...members: string[]): Promise<number> {
    const set = this.zsets.get(key);
    if (!set) return 0;
    let removed = 0;
    for (const m of members) {
      if (set.delete(m)) removed += 1;
    }
    return removed;
  }

  async zrange(
    key: string,
    min: number,
    max: number,
    opts?: { byScore?: boolean }
  ): Promise<string[]> {
    const set = this.zsets.get(key);
    if (!set) return [];
    const sorted = [...set.entries()].sort((a, b) => a[1] - b[1]);
    if (opts?.byScore) {
      return sorted
        .filter(([, score]) => score >= min && score <= max)
        .map(([member]) => member);
    }
    const end = max < 0 ? sorted.length + max + 1 : max + 1;
    return sorted.slice(Math.max(0, min), end).map(([member]) => member);
  }

  async sadd(key: string, ...members: string[]): Promise<number> {
    let set = this.zsets.get(key);
    if (!set) {
      set = new Map();
      this.zsets.set(key, set);
    }
    let added = 0;
    for (const m of members) {
      if (!set.has(m)) {
        set.set(m, 0);
        added += 1;
      }
    }
    return added;
  }

  async srem(key: string, ...members: string[]): Promise<number> {
    return this.zrem(key, ...members);
  }

  async smembers(key: string): Promise<string[]> {
    const set = this.zsets.get(key);
    return set ? [...set.keys()] : [];
  }

  async geoadd(
    key: string,
    coord: { longitude: number; latitude: number; member: string }
  ): Promise<number> {
    let map = this.geo.get(key);
    if (!map) {
      map = new Map();
      this.geo.set(key, map);
    }
    const isNew = !map.has(coord.member);
    map.set(coord.member, { longitude: coord.longitude, latitude: coord.latitude });
    return isNew ? 1 : 0;
  }

  async geosearch(
    key: string,
    center: { type: 'FROMLONLAT'; coordinate: { lon: number; lat: number } },
    shape: { type: 'BYRADIUS'; radius: number; radiusType: 'M' | 'KM' },
    order: 'ASC' | 'DESC' | 'asc' | 'desc' = 'ASC',
    _opts?: { withDist?: boolean }
  ): Promise<{ member: string; dist: number }[]> {
    const map = this.geo.get(key);
    if (!map) return [];
    const maxMeters =
      shape.radiusType === 'KM' ? shape.radius * 1000 : shape.radius;
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const results: { member: string; dist: number }[] = [];

    for (const [member, pos] of map.entries()) {
      const dLat = toRad(pos.latitude - center.coordinate.lat);
      const dLon = toRad(pos.longitude - center.coordinate.lon);
      const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(center.coordinate.lat)) *
          Math.cos(toRad(pos.latitude)) *
          Math.sin(dLon / 2) ** 2;
      const dist = 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      if (dist <= maxMeters) {
        results.push({ member, dist });
      }
    }
    const dir = order.toUpperCase() === 'DESC' ? -1 : 1;
    return results.sort((a, b) => (a.dist - b.dist) * dir);
  }
}

export type RedisClient = Redis | InMemoryRedisFallback;

const globalForRedis = globalThis as unknown as {
  safarRedis?: RedisClient;
};

function createRedisClient(): RedisClient {
  if (hasUpstashCredentials) {
    return Redis.fromEnv();
  }
  if (env.NODE_ENV !== 'test') {
    console.warn(
      '[safarsathi:redis] UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN missing; using in-memory Redis fallback until Upstash credentials are added to .env'
    );
  }
  return new InMemoryRedisFallback();
}

export const redis: RedisClient =
  globalForRedis.safarRedis ?? createRedisClient();

if (env.NODE_ENV !== 'production') {
  globalForRedis.safarRedis = redis;
}

export const isUsingUpstashRedis = hasUpstashCredentials;

/**
 * Sliding-window Upstash rate limiters for public route queries and KYC checks.
 * Uses @upstash/ratelimit when real Upstash Redis is configured.
 */
export const apiRateLimiter = hasUpstashCredentials
  ? new Ratelimit({
      redis: redis as Redis,
      limiter: Ratelimit.slidingWindow(60, '10 s'),
      analytics: true,
      prefix: 'safarsathi:ratelimit:api',
    })
  : null;

export const kycRateLimiter = hasUpstashCredentials
  ? new Ratelimit({
      redis: redis as Redis,
      limiter: Ratelimit.slidingWindow(5, '1 m'),
      analytics: true,
      prefix: 'safarsathi:ratelimit:kyc',
    })
  : null;

export async function checkRateLimit(
  limiter: Ratelimit | null,
  identifier: string
): Promise<{ success: boolean; remaining: number }> {
  if (!limiter) {
    return { success: true, remaining: 999 };
  }
  try {
    const result = await limiter.limit(identifier);
    return { success: result.success, remaining: result.remaining };
  } catch (err) {
    console.warn('[safarsathi:redis] Rate limit check bypassed after error:', err);
    return { success: true, remaining: 1 };
  }
}
