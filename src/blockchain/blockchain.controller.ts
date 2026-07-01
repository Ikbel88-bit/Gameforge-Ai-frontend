import { Body, Controller, Get, Post, Query, Req, UseGuards, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { BlockchainService } from './blockchain.service';
import { OnchainTestnetService } from './onchain-testnet.service';
import { LinkWalletDto } from './dto/link-wallet.dto';
import { VerifyOwnershipDto } from './dto/verify-ownership.dto';

@ApiTags('Blockchain')
@Controller('blockchain')
export class BlockchainController {
  constructor(
    private readonly blockchainService: BlockchainService,
    private readonly onchainTestnet: OnchainTestnetService,
  ) {}

  @Get('chain-info')
  @ApiOperation({ summary: 'Get blockchain chain info (public)' })
  async getChainInfo() {
    return this.blockchainService.getChainInfo();
  }

  @Get('testnet-info')
  @ApiOperation({
    summary: 'Public: Sepolia / testnet explorer links and ProofOfPlayLog contract address',
  })
  testnetInfo() {
    return this.onchainTestnet.getPublicInfo();
  }

  @Post('link-wallet')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Link wallet address to user account' })
  async linkWallet(@Req() req: any, @Body() dto: LinkWalletDto) {
    return this.blockchainService.linkWallet(
      req.user.sub,
      dto.walletAddress,
      dto.chain,
    );
  }

  @Get('wallet')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get linked wallet for current user' })
  async getWallet(@Req() req: any) {
    return this.blockchainService.getWallet(req.user.sub);
  }

  @Get('verify-ownership')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Verify ownership of a resource on blockchain' })
  async verifyOwnership(
    @Req() req: any,
    @Query() query: VerifyOwnershipDto,
  ) {
    return this.blockchainService.verifyOwnership({
      userId: req.user.sub,
      resourceId: query.resourceId,
      recordType: query.recordType,
    });
  }

  @Get('records')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List blockchain records for current user' })
  async listRecords(@Req() req: any, @Query('limit') limit?: string) {
    const limitNum = limit ? Math.min(100, parseInt(limit, 10) || 50) : 50;
    return this.blockchainService.listRecords(req.user.sub, limitNum);
  }

  @Get('admin/records')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'dev', 'devl')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Admin: list all blockchain records (paginated, newest first)',
    description: 'For Flutter / web dashboard. Requires admin, dev, or devl role.',
  })
  async adminListRecords(
    @Query('skip') skip?: string,
    @Query('limit') limit?: string,
  ) {
    const skipNum = skip ? parseInt(skip, 10) || 0 : 0;
    const limitNum = limit ? parseInt(limit, 10) || 50 : 50;
    return this.blockchainService.adminListRecords(skipNum, limitNum);
  }

  @Get('admin/blocks')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'dev', 'devl')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin: list latest internal blocks (newest first)' })
  async adminListBlocks(@Query('limit') limit?: string) {
    const limitNum = limit ? parseInt(limit, 10) || 20 : 20;
    return this.blockchainService.adminListBlocks(limitNum);
  }

  @Get('admin/record/:txHash')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'dev', 'devl')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin: get one record by txHash' })
  async adminGetRecord(@Param('txHash') txHash: string) {
    const record = await this.blockchainService.getRecordByTxHash(txHash);
    if (!record) {
      return { success: false, data: null };
    }
    return { success: true, data: record };
  }
}
