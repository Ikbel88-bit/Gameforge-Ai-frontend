import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { RedisService } from './redis.service';

@Injectable()
export class RateLimitService {
  private readonly logger = new Logger(RateLimitService.name);
  private warnedMemoryFallback = false;
  private readonly isProduction: boolean;

  constructor(private readonly redis: RedisService) {
    this.isProduction = (process.env.NODE_ENV || '').toLowerCase() === 'production';
  }

  async check(userId: string, endpoint: string, max: number, windowSeconds: number, ip?: string) {
    const uid = (userId || 'anonymous').trim() || 'anonymous';
    const ep = (endpoint || 'unknown').trim() || 'unknown';
    const safeIp = (ip || 'unknown').trim() || 'unknown';
    const key = `rate:${uid}:${safeIp}:${ep}`;
    if (!this.redis.hasDistributedBackend() && !this.warnedMemoryFallback) {
      this.warnedMemoryFallback = true;
      const msg = 'Rate limiting is using in-memory fallback. This is not cluster-safe and should not be used in production.';
      if (this.isProduction) this.logger.error(msg);
      else this.logger.warn(msg);
    }
    const { limited } = await this.redis.slidingWindowHit(key, max, windowSeconds);
    if (limited) {
      throw new ForbiddenException('Too many requests, please try again later');
    }
  }
}
