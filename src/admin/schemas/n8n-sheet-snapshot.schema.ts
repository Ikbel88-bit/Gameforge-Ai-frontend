import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type N8nSheetSnapshotDocument = N8nSheetSnapshot & Document;

/** Optional: n8n HTTP Request pushes aggregated row stats from Google Sheets (discounts sheet, etc.). */
@Schema({ timestamps: true })
export class N8nSheetSnapshot {
  @Prop({ required: true, unique: true, index: true })
  sheetKey: string;

  @Prop({ type: Object, default: {} })
  summary: Record<string, unknown>;

  @Prop({ default: 'n8n' })
  source?: string;
}

export const N8nSheetSnapshotSchema = SchemaFactory.createForClass(N8nSheetSnapshot);
