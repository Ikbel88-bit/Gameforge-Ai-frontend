import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { N8nSheetSnapshot, N8nSheetSnapshotDocument } from './schemas/n8n-sheet-snapshot.schema';

@Injectable()
export class AdminSnapshotService {
  constructor(
    @InjectModel(N8nSheetSnapshot.name)
    private readonly snapshotModel: Model<N8nSheetSnapshotDocument>,
  ) {}

  async upsertSheetSnapshot(sheetKey: string, summary: Record<string, unknown>, source = 'n8n') {
    const key = String(sheetKey || '').trim();
    if (!key) return null;
    return this.snapshotModel.findOneAndUpdate(
      { sheetKey: key },
      { $set: { summary, source } },
      { upsert: true, new: true },
    ).lean();
  }

  async listSnapshots() {
    const items = await this.snapshotModel.find().sort({ updatedAt: -1 }).lean();
    return items.map((s: any) => ({
      sheetKey: s.sheetKey,
      summary: s.summary,
      updatedAt: s.updatedAt,
      source: s.source,
    }));
  }
}
