import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class InternalApiKeyGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expected =
      this.configService.get<string>('internal.apiKey')?.trim() || '';
    if (!expected) {
      throw new ServiceUnavailableException(
        'Internal API key is not configured',
      );
    }

    const req = context.switchToHttp().getRequest();
    const header =
      (req.headers['x-internal-api-key'] as string | undefined)?.trim() ||
      (req.headers['X-Internal-Api-Key'] as string | undefined)?.trim();

    if (!header || header !== expected) {
      throw new UnauthorizedException('Invalid internal API key');
    }

    return true;
  }
}
