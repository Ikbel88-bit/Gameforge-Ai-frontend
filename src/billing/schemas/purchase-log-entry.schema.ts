import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type PurchaseLogEntryDocument = PurchaseLogEntry & Document;

/** Mirror of payloads sent to STRIPE_PURCHASE_LOG_WEBHOOK_URL (n8n → Sheets) for admin analytics. */
@Schema({ timestamps: true })
export class PurchaseLogEntry {
  @Prop({ index: true })
  userId?: string;

  @Prop()
  eventType?: string;

  @Prop({ index: true })
  stripeEventId?: string;

  @Prop()
  kind?: string;

  @Prop({ index: true })
  discountId?: string;

  @Prop()
  oldPriceCents?: number;

  @Prop()
  newPriceCents?: number;

  /** max(0, old - new) */
  @Prop({ default: 0 })
  discountSavedCents?: number;

  @Prop()
  productId?: string;

  @Prop()
  billingId?: string;

  @Prop({ default: 'usd' })
  currency?: string;

  @Prop({ default: false })
  simulated?: boolean;

  @Prop({ type: Object })
  rawPayload?: Record<string, unknown>;
}

export const PurchaseLogEntrySchema = SchemaFactory.createForClass(PurchaseLogEntry);
PurchaseLogEntrySchema.index({ userId: 1, createdAt: -1 });
PurchaseLogEntrySchema.index({ createdAt: -1 });
