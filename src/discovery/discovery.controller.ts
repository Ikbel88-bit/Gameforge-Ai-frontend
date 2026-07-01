import { Controller, Post, Get, Body, UseGuards, Request, Param } from '@nestjs/common';
import { DiscoveryService } from './discovery.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

@Controller('discovery')
@UseGuards(JwtAuthGuard)
export class DiscoveryController {
  constructor(private readonly discoveryService: DiscoveryService) {}

  @Post('record/:projectId')
  async record(@Request() req, @Param('projectId') projectId: string) {
    return this.discoveryService.recordDiscovery(req.user.id, projectId);
  }

  @Get('my-discoveries')
  async getMyDiscoveries(@Request() req) {
    return this.discoveryService.getMyDiscoveries(req.user.id);
  }
}
