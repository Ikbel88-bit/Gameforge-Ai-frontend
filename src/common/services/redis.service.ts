import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private readonly memory = new Map<string, { value: string; expiresAt: number }>();
  private readonly memorySlidingWindow = new Map<string, number[]>();
  private readonly hasRedisConfig: boolean;
  private readonly isProduction: boolean;

  constructor(private readonly configService: ConfigService) {
    const url = (this.configService.get<string>('redis.url') || '').trim();
    this.hasRedisConfig = !!url;
    this.isProduction = (this.configService.get<string>('NODE_ENV') || process.env.NODE_ENV || '').toLowerCase() === 'production';
    if (!url) {
      if (this.isProduction) {
        this.logger.error('REDIS_URL not configured in production. In-memory fallback is not multi-instance safe.');
      } else {
        this.logger.warn('REDIS_URL not configured. Using in-memory fallback.');
      }
      return;
    }
    this.client = new Redis(url, { lazyConnect: true, maxRetriesPerRequest: 2 });
    this.client.on('error', (e) => this.logger.error(`Redis error: ${e?.message || e}`));
    this.client.connect().catch((e) => {
      this.logger.error(`Redis connect failed, fallback enabled: ${e?.message || e}`);
      this.client = null;
    });
  }

  private cleanupMemory() {
    const now = Date.now();
    for (const [k, v] of this.memory.entries()) {
      if (v.expiresAt <= now) this.memory.delete(k);
    }
  }

  async get(key: string): Promise<string | null> {
    if (this.client) {
      try {
        return await this.client.get(key);
      } catch (e) {
        this.logger.error(`Redis GET failed for key "${key}"`, e as any);
      }
    }
    this.cleanupMemory();
    const hit = this.memory.get(key);
    return hit ? hit.value : null;
  }

  async setEx(key: string, ttlSeconds: number, value: string): Promise<void> {
    if (this.client) {
      try {
        await this.client.set(key, value, 'EX', ttlSeconds);
        return;
      } catch (e) {
        this.logger.error(`Redis SETEX failed for key "${key}"`, e as any);
      }
    }
    this.memory.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  async incr(key: string): Promise<number> {
    if (this.client) {
      try {
        return await this.client.incr(key);
      } catch (e) {
        this.logger.error(`Redis INCR failed for key "${key}"`, e as any);
      }
    }
    this.cleanupMemory();
    const current = Number(this.memory.get(key)?.value || '0') + 1;
    const exp = this.memory.get(key)?.expiresAt ?? Date.now() + 60_000;
    this.memory.set(key, { value: String(current), expiresAt: exp });
    return current;
  }

  async incrWithExpire(key: string, ttlSeconds: number): Promise<number> {
    if (this.client) {
      try {
        const script = `
          local count = redis.call("INCR", KEYS[1])
          if count == 1 then
            redis.call("EXPIRE", KEYS[1], ARGV[1])
          end
          return count
        `;
        const incrResult = await this.client.eval(script, 1, key, String(ttlSeconds));
        if (typeof incrResult === 'number') {
          return incrResult;
        }
      } catch (e) {
        this.logger.error(`Redis INCR+EXPIRE script failed for key "${key}"`, e as any);
      }
    }
    this.cleanupMemory();
    const now = Date.now();
    const current = Number(this.memory.get(key)?.value || '0') + 1;
    const expiresAt = this.memory.get(key)?.expiresAt ?? now + ttlSeconds * 1000;
    this.memory.set(key, { value: String(current), expiresAt });
    return current;
  }

  async expire(key: string, ttlSeconds: number): Promise<void> {
    if (this.client) {
      try {
        await this.client.expire(key, ttlSeconds);
        return;
      } catch (e) {
        this.logger.error(`Redis EXPIRE failed for key "${key}"`, e as any);
      }
    }
    const item = this.memory.get(key);
    if (!item) return;
    this.memory.set(key, { value: item.value, expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  async del(key: string): Promise<void> {
    if (this.client) {
      try {
        await this.client.del(key);
        return;
      } catch (e) {
        this.logger.error(`Redis DEL failed for key "${key}"`, e as any);
      }
    }
    this.memory.delete(key);
  }

  async getDel(key: string): Promise<string | null> {
    if (this.client) {
      try {
        const result = await this.client.call('GETDEL', key);
        return typeof result === 'string' ? result : null;
      } catch (e) {
        this.logger.error(`Redis GETDEL failed for key "${key}"`, e as any);
      }
    }
    this.cleanupMemory();
    const hit = this.memory.get(key);
    if (!hit) return null;
    this.memory.delete(key);
    return hit.value;
  }

  async onModuleDestroy() {
    if (this.client) {
      try {
        await this.client.quit();
      } catch (e) {
        this.logger.error('Redis quit failed', e as any);
      }
      this.client = null;
    }
  }

  async slidingWindowHit(
    key: string,
    max: number,
    windowSeconds: number,
  ): Promise<{ count: number; limited: boolean }> {
    const nowMs = Date.now();
    const minScore = nowMs - windowSeconds * 1000;
    if (this.client) {
      try {
        const script = `
          redis.call("ZREMRANGEBYSCORE", KEYS[1], 0, ARGV[1])
          redis.call("ZADD", KEYS[1], ARGV[2], ARGV[3])
          local count = redis.call("ZCARD", KEYS[1])
          redis.call("EXPIRE", KEYS[1], ARGV[4])
          return count
        `;
        const member = `${nowMs}:${Math.random().toString(36).slice(2, 10)}`;
        const countResult = await this.client.eval(
          script,
          1,
          key,
          String(minScore),
          String(nowMs),
          member,
          String(windowSeconds),
        );
        const count = Number(countResult || 0);
        return { count, limited: count > max };
      } catch (e) {
        this.logger.error(`Redis sliding-window script failed for key "${key}"`, e as any);
      }
    }

    const bucket = this.memorySlidingWindow.get(key) || [];
    const filtered = bucket.filter((ts) => ts > minScore);
    filtered.push(nowMs);
    this.memorySlidingWindow.set(key, filtered);
    return { count: filtered.length, limited: filtered.length > max };
  }

  hasDistributedBackend(): boolean {
    return this.hasRedisConfig && !!this.client;
  }
}
