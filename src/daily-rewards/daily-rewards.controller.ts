import { Controller, Post, Get, Body, UseGuards, Request } from '@nestjs/common';
import { DailyRewardsService } from './daily-rewards.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Controller('daily-rewards')
@UseGuards(JwtAuthGuard)
export class DailyRewardsController {
  constructor(private readonly dailyRewardsService: DailyRewardsService) {}

  @Post('claim')
  async claim(@Request() req, @Body() body: { rewardType: string; amount: number }) {
    return this.dailyRewardsService.claimReward(req.user.id, body.rewardType, body.amount || 1);
  }

  @Get('my-claims')
  async getMyClaims(@Request() req) {
    return this.dailyRewardsService.getMyClaims(req.user.id);
  }
}
