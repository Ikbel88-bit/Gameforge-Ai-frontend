import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Feuille1Entry, Feuille1EntryDocument } from './schemas/feuille1-entry.schema';

export type Feuille1RowDto = {
  userId: string;
  date: string | Date;
  score: number;
  txHash: string;
  statut: string;
  erreur?: string;
};

@Injectable()
export class Feuille1Service {
  constructor(
    @InjectModel(Feuille1Entry.name)
    private readonly model: Model<Feuille1EntryDocument>,
  ) {}

  async upsertRow(dto: Feuille1RowDto) {
    const userId = String(dto.userId || '').trim();
    const txHash = String(dto.txHash || '').trim();
    if (!userId) throw new BadRequestException('userId is required');
    if (!txHash) throw new BadRequestException('txHash is required');

    let date: Date;
    if (dto.date instanceof Date) {
      date = dto.date;
    } else {
      date = new Date(String(dto.date));
      if (Number.isNaN(date.getTime())) {
        throw new BadRequestException('Invalid date');
      }
    }

    const score = Number(dto.score);
    if (!Number.isFinite(score)) {
      throw new BadRequestException('score must be a number');
    }

    await this.model.findOneAndUpdate(
      { userId, txHash },
      {
        $set: {
          userId,
          txHash,
          date,
          score,
          statut: String(dto.statut || '').trim() || '—',
          erreur: dto.erreur != null ? String(dto.erreur) : '',
        },
      },
      { upsert: true, new: true },
    );
    return { success: true };
  }

  async upsertRows(rows: Feuille1RowDto[]) {
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new BadRequestException('rows must be a non-empty array');
    }
    const max = Math.min(500, rows.length);
    for (let i = 0; i < max; i++) {
      await this.upsertRow(rows[i]);
    }
    return { success: true, imported: max };
  }

  async listRecent(limit = 50, userId?: string) {
    const l = Math.min(200, Math.max(1, Math.floor(limit)));
    const q = userId ? { userId: String(userId).trim() } : {};
    const items = await this.model.find(q).sort({ createdAt: -1 }).limit(l).lean();
    return items.map((e: any) => this.toDisplayRow(e));
  }

  /** Stats for Feuille 1 (score / succès). */
  async getStats(userId?: string) {
    const match = userId ? { userId: String(userId).trim() } : {};
    const [total, agg] = await Promise.all([
      this.model.countDocuments(match),
      this.model.aggregate([
        { $match: match },
        {
          $group: {
            _id: null,
            sumScore: { $sum: '$score' },
            successCount: {
              $sum: {
                $cond: [
                  {
                    $regexMatch: {
                      input: { $toLower: { $ifNull: ['$statut', ''] } },
                      regex: 'succ|success|ok|confirm',
                      options: 'i',
                    },
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]),
    ]);
    const g = agg[0];
    return {
      totalRows: total,
      totalScore: g?.sumScore ?? 0,
      successRows: g?.successCount ?? 0,
    };
  }

  /** Daily success rate series for charts (7d/30d). */
  async getDailySuccessSeries(days = 7, userId?: string) {
    const d = Math.min(90, Math.max(1, Math.floor(days)));
    const uid = userId ? String(userId).trim() : '';

    const now = new Date();
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    start.setUTCDate(start.getUTCDate() - (d - 1));

    const match: any = { date: { $gte: start, $lte: now } };
    if (uid) match.userId = uid;

    const agg = await this.model.aggregate([
      { $match: match },
      {
        $addFields: {
          day: {
            $dateToString: { date: '$date', format: '%Y-%m-%d' },
          },
          statutLower: { $toLower: { $ifNull: ['$statut', ''] } },
        },
      },
      {
        $group: {
          _id: '$day',
          total: { $sum: 1 },
          success: {
            $sum: {
              $cond: [
                {
                  $regexMatch: {
                    input: '$statutLower',
                    regex: 'succ|success|ok|confirm',
                    options: 'i',
                  },
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]);

    const byDay = new Map<string, { total: number; success: number }>();
    for (const row of agg) {
      byDay.set(String(row._id), {
        total: Number(row.total ?? 0),
        success: Number(row.success ?? 0),
      });
    }

    const labels: string[] = [];
    const totalRows: number[] = [];
    const successRows: number[] = [];
    const successRatePct: number[] = [];

    for (let i = 0; i < d; i++) {
      const dayStart = new Date(start);
      dayStart.setUTCDate(dayStart.getUTCDate() + i);
      const key = dayStart.toISOString().slice(0, 10);
      const row = byDay.get(key) || { total: 0, success: 0 };
      const rate = row.total > 0 ? (row.success * 100) / row.total : 0;
      labels.push(dayStart.toLocaleDateString('en-US', { weekday: 'short' }));
      totalRows.push(row.total);
      successRows.push(row.success);
      successRatePct.push(Number(rate.toFixed(1)));
    }

    return { labels, totalRows, successRows, successRatePct, range: d === 30 ? '30d' : `${d}d` };
  }

  private toDisplayRow(e: any) {
    const tx = e.txHash || '';
    const hashShort =
      tx.length > 14 ? `${tx.substring(0, 6)}…${tx.substring(tx.length - 4)}` : tx;
    const uid = e.userId || '';
    const userShort =
      uid.length > 14 ? `${uid.substring(0, 8)}…${uid.substring(uid.length - 4)}` : uid;
    const st = String(e.statut || '');
    const lower = st.toLowerCase();
    let uiType: 'received' | 'sent' | 'failed' | 'neutral' = 'neutral';
    if (/succ|success|confirm|ok/i.test(st)) uiType = 'received';
    else if (/err|fail|éch/i.test(st)) uiType = 'failed';
    else if (/envoy|sent|pending/i.test(st)) uiType = 'sent';

    return {
      userId: uid,
      userIdShort: userShort,
      date: e.date,
      dateIso: e.date instanceof Date ? e.date.toISOString() : e.date,
      score: e.score,
      txHash: tx,
      hashShort,
      statut: st,
      erreur: e.erreur || '',
      uiType,
      statusConfirmed: /succ|success|confirm|ok/i.test(st),
    };
  }
}
