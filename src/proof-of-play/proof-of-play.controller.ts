import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Query,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { TriggerN8nWebhookDto } from './dto/trigger-n8n-webhook.dto';
import { ProofOfPlayService } from './proof-of-play.service';
import { GiftBadgeDto } from './dto/gift-badge.dto';

@ApiTags('Proof of Play', 'Internal (automation)')
@Controller('proof-of-play')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ProofOfPlayController {
  constructor(private readonly proofOfPlayService: ProofOfPlayService) {}

  @Post('n8n/trigger')
  @ApiBody({
    type: TriggerN8nWebhookDto,
    description:
      'Validated fields below; extra root keys are preserved for automation. userId always comes from JWT.',
  })
  @ApiOperation({
    summary:
      'Run Proof-of-Play automation (conditions + sheets + mint + notifications)',
    description:
      'Requires JWT. Runs workflow directly in backend code: IF conditions, append Feuille 2, mint on-chain, append Feuille 1 log, create in-app reward notification, and persist history.',
  })
  async triggerN8n(@Req() req: any, @Body() rawBody: object) {
    const raw =
      rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)
        ? (rawBody as Record<string, unknown>)
        : {};
    const dto = plainToInstance(TriggerN8nWebhookDto, raw);
    const errors = await validate(dto);
    if (errors.length > 0) {
      throw new BadRequestException(errors);
    }
    return this.proofOfPlayService.forwardToN8nWebhook(req.user.sub, dto, raw);
  }

  @Get('history/me')
  @ApiOperation({ summary: 'Get my complete Proof-of-Play history (runs + badges)' })
  async myHistory(@Req() req: any) {
    return this.proofOfPlayService.getUserHistory(req.user.sub);
  }

  @Get('history/:userId')
  @ApiOperation({ summary: 'Admin/dev: get complete history for one user' })
  async userHistory(@Req() req: any, @Param('userId') userId: string) {
    const role = String(req.user?.role || '').toLowerCase();
    if (!['admin', 'dev', 'devl'].includes(role)) {
      throw new ForbiddenException('Admin/dev only');
    }
    return this.proofOfPlayService.getUserHistory(userId);
  }

  @Get('history')
  @ApiOperation({ summary: 'Admin/dev: recent global Proof-of-Play runs' })
  async globalHistory(@Req() req: any, @Query('limit') limit?: string) {
    const role = String(req.user?.role || '').toLowerCase();
    if (!['admin', 'dev', 'devl'].includes(role)) {
      throw new ForbiddenException('Admin/dev only');
    }
    const l = limit != null ? parseInt(limit, 10) || 200 : 200;
    return this.proofOfPlayService.getHistoryGlobal(l);
  }

  @Get('badges/users/search')
  @ApiOperation({ summary: 'Search users by name/email for gifting' })
  async searchUsers(
    @Req() req: any,
    @Query('q') q?: string,
    @Query('limit') limit?: string,
  ) {
    const term = String(q || '').trim();
    if (!term) throw new BadRequestException('Query q is required');
    const l = limit != null ? parseInt(limit, 10) || 20 : 20;
    return this.proofOfPlayService.searchUsersForGift(term, req.user.sub, l);
  }

  @Get('badges/me')
  @ApiOperation({ summary: 'My badges inventory (current holdings)' })
  async myBadges(@Req() req: any) {
    return this.proofOfPlayService.listMyBadges(req.user.sub);
  }

  @Get('badges/gifts/me')
  @ApiOperation({ summary: 'My badges gifts history (sent/received)' })
  async myGifts(@Req() req: any) {
    return this.proofOfPlayService.listMyGifts(req.user.sub);
  }

  @Post('badges/gift')
  @ApiBody({ type: GiftBadgeDto })
  @ApiOperation({ summary: 'Gift a badge to another user (sender loses, receiver gains)' })
  async giftBadge(@Req() req: any, @Body() dto: GiftBadgeDto) {
    return this.proofOfPlayService.giftBadge({
      fromUserId: req.user.sub,
      toUserId: dto.toUserId,
      badgeKey: dto.badgeKey,
    });
  }
}
