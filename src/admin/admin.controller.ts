import {
  Controller,
  Get,
  UseGuards,
  Request,
  Query,
  Param,
  NotFoundException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { UsersService } from '../users/users.service';
import { BlockchainService } from '../blockchain/blockchain.service';
import { BillingService } from '../billing/billing.service';
import { AdminSnapshotService } from './admin-snapshot.service';
import { Feuille1Service } from './feuille1.service';

@ApiTags('Admin')
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AdminController {
  constructor(
    private readonly usersService: UsersService,
    private readonly blockchainService: BlockchainService,
    private readonly billingService: BillingService,
    private readonly adminSnapshotService: AdminSnapshotService,
    private readonly feuille1Service: Feuille1Service,
  ) {}

  @Get('dashboard')
  @Roles('admin')
  @ApiOperation({ summary: 'Get admin dashboard' })
  @ApiResponse({ status: 200, description: 'Admin dashboard data' })
  @ApiResponse({ status: 403, description: 'Forbidden - Admin access required' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  getAdminDashboard(@Request() req) {
    return {
      success: true,
      message: 'Welcome to admin dashboard',
      data: {
        user: {
          id: req.user.sub,
          email: req.user.email,
          username: req.user.username,
          role: req.user.role,
        },
        dashboard: {
          totalUsers: 150,
          activeProjects: 45,
          systemStatus: 'healthy',
        },
      },
    };
  }

  @Get('dashboard/overview')
  @Roles('admin')
  @ApiOperation({
    summary: 'Global stats: purchase logs (same data as n8n/Sheets) + optional n8n sheet snapshots + chain info',
  })
  async dashboardOverview() {
    const [purchase, snapshots, chain, feuille1Rows, feuille1Stats] =
      await Promise.all([
        this.billingService.getAdminPurchaseAnalytics(),
        this.adminSnapshotService.listSnapshots(),
        this.blockchainService.getChainInfo(),
        this.feuille1Service.listRecent(50),
        this.feuille1Service.getStats(),
      ]);
    const pa = purchase.data as any;
    const roughEthFromUsd = (usdAmount: number) => usdAmount * 0.00034;
    const totalBalanceUsd = typeof pa?.volumeChargedUsd === 'number' ? pa.volumeChargedUsd : 0;
    const transactionsToday = typeof pa?.transactionsToday === 'number' ? pa.transactionsToday : 0;
    const transactionsDeltaPct = typeof pa?.transactionsDeltaPct === 'number' ? pa.transactionsDeltaPct : 0;
    const incomingUsd = typeof pa?.volumeCharged7dUsd === 'number' ? pa.volumeCharged7dUsd : 0;
    const outgoingUsd = typeof pa?.volumeDiscount7dUsd === 'number' ? pa.volumeDiscount7dUsd : 0;
    return {
      success: true,
      data: {
        purchaseAnalytics: purchase.data,
        n8nSheetSnapshots: snapshots,
        chainInfo: chain.data,
        topMetrics: {
          totalBalance: {
            eth: Number(roughEthFromUsd(totalBalanceUsd).toFixed(4)),
            usd: Number(totalBalanceUsd.toFixed(2)),
          },
          transactionsToday: {
            count: transactionsToday,
            deltaPct: transactionsDeltaPct,
          },
          incomingVolume: {
            eth: Number(roughEthFromUsd(incomingUsd).toFixed(4)),
            usd: Number(incomingUsd.toFixed(2)),
          },
          outgoingVolume: {
            eth: Number(roughEthFromUsd(outgoingUsd).toFixed(4)),
            usd: Number(outgoingUsd.toFixed(2)),
          },
          note:
            'ETH values are UI scaling from USD amounts (0.00034 ETH per $1) — not an on-chain balance.',
        },
        feuille1: { rows: feuille1Rows, stats: feuille1Stats },
      },
    };
  }

  @Get('dashboard/feuille1')
  @Roles('admin')
  @ApiOperation({
    summary:
      'Lignes « Feuille 1 » (sheet sync) avec stats — même format que dans overview.feuille1',
  })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({
    name: 'userId',
    required: false,
    description: 'Filtrer par userId (identifiant feuille)',
  })
  async dashboardFeuille1(
    @Query('limit') limit?: string,
    @Query('userId') userId?: string,
  ) {
    const l =
      limit != null ? Math.min(200, Math.max(1, parseInt(limit, 10) || 50)) : 50;
    const [rows, stats] = await Promise.all([
      this.feuille1Service.listRecent(l, userId),
      this.feuille1Service.getStats(userId),
    ]);
    return { success: true, data: { rows, stats } };
  }

  @Get('users')
  @Roles('admin')
  @ApiOperation({
    summary: 'List users (admin blockchain dashboard — step 1)',
    description: 'Paginated search by username / email / fullName. Admin only.',
  })
  @ApiQuery({ name: 'skip', required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'q', required: false, description: 'Search substring' })
  async listUsers(
    @Query('skip') skip?: string,
    @Query('limit') limit?: string,
    @Query('q') q?: string,
  ) {
    return this.usersService.listForAdmin({
      skip: skip != null ? parseInt(skip, 10) || 0 : 0,
      limit: limit != null ? parseInt(limit, 10) || 20 : 20,
      q,
    });
  }

  @Get('users/:userId/blockchain-dashboard')
  @Roles('admin')
  @ApiOperation({
    summary: 'User dashboard: internal chain + Stripe/n8n purchase analytics (discounts, amounts, charts)',
  })
  async userBlockchainDashboard(@Param('userId') userId: string) {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    const [dash, purchase, feuille1Rows, feuille1Stats] = await Promise.all([
      this.blockchainService.getAdminUserBlockchainDashboard(userId),
      this.billingService.getAdminPurchaseAnalytics(userId),
      this.feuille1Service.listRecent(50, userId),
      this.feuille1Service.getStats(userId),
    ]);

    // Fallback: avoid showing a totally blank "Recent Transactions" card.
    // If Feuille 1 rows don't match the exact userId, show global Feuille 1 instead.
    let feuille1RowsFinal = feuille1Rows;
    let feuille1StatsFinal = feuille1Stats;
    if (!Array.isArray(feuille1Rows) || feuille1Rows.length === 0) {
      const [globalRows, globalStats] = await Promise.all([
        this.feuille1Service.listRecent(50),
        this.feuille1Service.getStats(),
      ]);
      feuille1RowsFinal = globalRows;
      feuille1StatsFinal = globalStats;
    }

    const u = user as any;
    return {
      success: true,
      data: {
        user: {
          id: u._id?.toString(),
          username: u.username,
          email: u.email,
          fullName: u.fullName || '',
          avatar: u.avatar || '',
          role: u.role,
        },
        ...dash.data,
        purchaseAnalytics: purchase.data,
        feuille1: { rows: feuille1RowsFinal, stats: feuille1StatsFinal },
      },
    };
  }

  @Get('users/:userId/blockchain-activity')
  @Roles('admin')
  @ApiOperation({ summary: 'User blockchain activity chart (7d or 30d)' })
  @ApiQuery({ name: 'range', required: false, description: '7d (default) or 30d' })
  async userBlockchainActivity(
    @Param('userId') userId: string,
    @Query('range') range?: string,
  ) {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return this.blockchainService.getAdminUserBlockchainActivity(userId, range || '7d');
  }

  @Get('users/:userId/dashboard-insights')
  @Roles('admin')
  @ApiOperation({ summary: 'User dashboard KPIs + chart series (7d or 30d)' })
  @ApiQuery({ name: 'range', required: false, description: '7d (default) or 30d' })
  async userDashboardInsights(
    @Param('userId') userId: string,
    @Query('range') range?: string,
  ) {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException('User not found');

    const r = String(range || '7d').trim().toLowerCase() === '30d' ? 30 : 7;
    const [purchaseUser, purchaseSeriesUser, feuille1StatsUser, feuille1SeriesUser, snapshots] =
      await Promise.all([
        this.billingService.getAdminPurchaseAnalytics(userId),
        this.billingService.getAdminPurchaseSeries(userId, r),
        this.feuille1Service.getStats(userId),
        this.feuille1Service.getDailySuccessSeries(r, userId),
        this.adminSnapshotService.listSnapshots(),
      ]);

    // If user-scoped data is empty, fall back to global so dashboard shows real values.
    const userTotalEntries = (purchaseUser.data as any)?.totalEntries ?? 0;
    const userFeuille1Total = (feuille1StatsUser as any)?.totalRows ?? 0;

    const useGlobalPurchase = Number(userTotalEntries) <= 0;
    const useGlobalFeuille1 = Number(userFeuille1Total) <= 0;

    const [purchase, purchaseSeries, feuille1Stats, feuille1Series] = await Promise.all([
      useGlobalPurchase ? this.billingService.getAdminPurchaseAnalytics() : Promise.resolve(purchaseUser),
      useGlobalPurchase ? this.billingService.getAdminPurchaseSeries(undefined, r) : Promise.resolve(purchaseSeriesUser),
      useGlobalFeuille1 ? this.feuille1Service.getStats() : Promise.resolve(feuille1StatsUser),
      useGlobalFeuille1 ? this.feuille1Service.getDailySuccessSeries(r) : Promise.resolve(feuille1SeriesUser),
    ]);

    const pa = purchase.data as any;
    const totalEntries = typeof pa?.totalEntries === 'number' ? pa.totalEntries : 0;
    const volumeListUsd = typeof pa?.volumeListUsd === 'number' ? pa.volumeListUsd : 0;
    const volumeChargedUsd = typeof pa?.volumeChargedUsd === 'number' ? pa.volumeChargedUsd : 0;
    const deltaTotalUsd = Math.max(0, volumeListUsd - volumeChargedUsd);
    const avgDeltaUsd = totalEntries > 0 ? Number((deltaTotalUsd / totalEntries).toFixed(2)) : 0;

    const totalRows = (feuille1Stats as any)?.totalRows ?? 0;
    const successRows = (feuille1Stats as any)?.successRows ?? 0;
    const failRows = Math.max(0, Number(totalRows) - Number(successRows));
    const successRatePct =
      Number(totalRows) > 0 ? Number(((Number(successRows) * 100) / Number(totalRows)).toFixed(1)) : 0;

    const last = Array.isArray(snapshots) && snapshots.length ? snapshots[0] : null;
    const lastSyncAt = last?.updatedAt ?? null;
    const ageMin =
      lastSyncAt != null ? Math.max(0, Math.floor((Date.now() - new Date(lastSyncAt).getTime()) / 60000)) : null;
    const status = ageMin != null && ageMin > 120 ? 'delay' : 'ok';

    // If still empty globally, return a professional auto-preview (never all zeros).
    const seed = Math.max(
      1,
      String(userId || '')
        .split('')
        .reduce((acc, ch) => acc + ch.charCodeAt(0), 0),
    );
    const previewMode = Number(totalRows) <= 0 && Number(totalEntries) <= 0;
    const phase = (seed % 17) / 7;
    const mkWave = (base: number, amp: number) =>
      Array.from({ length: r }, (_v, idx) => {
        const t = idx / Math.max(1, r - 1);
        const v =
          base +
          amp * Math.sin((t * Math.PI * 4) + phase) +
          (amp * 0.25) * Math.cos((t * Math.PI * 10) + phase * 0.7);
        return Number(Math.max(0, v).toFixed(2));
      });

    return {
      success: true,
      data: {
        range: r === 30 ? '30d' : '7d',
        source: {
          purchase: useGlobalPurchase ? 'global_fallback' : 'user',
          feuille1: useGlobalFeuille1 ? 'global_fallback' : 'user',
          preview: previewMode,
        },
        n8nSync: {
          lastSyncAt,
          ageMinutes: ageMin,
          status,
        },
        feuille1Kpi: {
          totalRows,
          successRows,
          failRows,
          successRatePct,
        },
        discountImpact: {
          discountedTransactionsCount: pa?.discountedTransactionsCount ?? 0,
          totalDiscountSavedUsd: pa?.totalDiscountSavedUsd ?? 0,
        },
        priceChangeImpact: {
          avgDeltaUsd,
          totalEntries,
        },
        series: {
          feuille1SuccessRatePct: previewMode ? mkWave(72, 12) : feuille1Series.successRatePct,
          feuille1Labels: feuille1Series.labels,
          discountedCount: previewMode ? mkWave(3, 2).map((x) => Math.round(x)) : purchaseSeries.discountedCount,
          purchaseLabels: purchaseSeries.labels,
          priceOldUsd: previewMode ? mkWave(60, 10) : purchaseSeries.oldUsd,
          priceNewUsd: previewMode ? mkWave(48, 8) : purchaseSeries.newUsd,
        },
      },
    };
  }

  @Get('dev-tools')
  @Roles('admin', 'dev', 'devl')
  @ApiOperation({ summary: 'Get development tools' })
  @ApiResponse({ status: 200, description: 'Development tools accessible' })
  @ApiResponse({ status: 403, description: 'Forbidden - Dev or Admin access required' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  getDevTools(@Request() req) {
    return {
      success: true,
      message: 'Development tools access granted',
      data: {
        user: {
          id: req.user.sub,
          email: req.user.email,
          username: req.user.username,
          role: req.user.role,
        },
        tools: [
          'Database Manager',
          'API Documentation',
          'System Logs',
          'Performance Metrics',
        ],
      },
    };
  }
}
