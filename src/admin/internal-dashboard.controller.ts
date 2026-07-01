import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InternalApiKeyGuard } from '../common/guards/internal-api-key.guard';
import { AdminSnapshotService } from './admin-snapshot.service';
import { Feuille1Service } from './feuille1.service';
import type { Feuille1RowDto } from './feuille1.service';

@ApiTags('Internal (n8n / automation)')
@Controller('internal/dashboard')
@UseGuards(InternalApiKeyGuard)
@ApiHeader({
  name: 'X-Internal-Api-Key',
  description: 'Same as INTERNAL_API_KEY',
  required: true,
})
export class InternalDashboardController {
  constructor(
    private readonly snapshots: AdminSnapshotService,
    private readonly feuille1: Feuille1Service,
  ) {}

  @Post('sheet-snapshot')
  @ApiOperation({
    summary:
      'Push aggregated stats from Google Sheets / n8n (discount counts, totals, etc.) for admin dashboard',
    description:
      'Body: { "sheetKey": "discounts" | "purchases" | "scores", "summary": { ... arbitrary JSON from your sheet } }',
  })
  async sheetSnapshot(
    @Body()
    body: {
      sheetKey: string;
      summary?: Record<string, unknown>;
    },
  ) {
    const summary = body.summary && typeof body.summary === 'object' ? body.summary : {};
    await this.snapshots.upsertSheetSnapshot(body.sheetKey, summary);
    return { success: true };
  }

  @Post('feuille1-row')
  @ApiOperation({
    summary: 'Upsert one row from Google Sheet « Feuille 1 » (userId, date, score, txHash, statut, erreur)',
  })
  async feuille1Row(@Body() body: Feuille1RowDto) {
    return this.feuille1.upsertRow(body);
  }

  @Post('feuille1-rows')
  @ApiOperation({ summary: 'Batch upsert (max 500) — sync from n8n after reading Sheet' })
  async feuille1Rows(@Body() body: { rows: Feuille1RowDto[] }) {
    return this.feuille1.upsertRows(body.rows || []);
  }
}
