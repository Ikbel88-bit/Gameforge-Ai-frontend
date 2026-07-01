import { Module } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { InternalApiKeyGuard } from './guards/internal-api-key.guard';
import { RolesGuard } from './guards/roles.guard';
import { RedisService } from './services/redis.service';
import { RateLimitService } from './services/rate-limit.service';

@Module({
  imports: [
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        secret: configService.get<string>('jwt.secret') || 'default-secret',
        signOptions: { expiresIn: configService.get<string>('jwt.expiresIn') || '7d' } as any,
      }),
      inject: [ConfigService],
    }),
  ],
  providers: [JwtAuthGuard, InternalApiKeyGuard, RolesGuard, RedisService, RateLimitService],
  exports: [JwtAuthGuard, InternalApiKeyGuard, RolesGuard, JwtModule, RedisService, RateLimitService],
})
export class CommonModule {}
