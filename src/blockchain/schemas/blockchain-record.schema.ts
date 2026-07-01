import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type BlockchainRecordDocument = BlockchainRecord & Document;

export type RecordType = 'template_purchase' | 'asset_purchase' | 'subscription_event';

@Schema({ timestamps: true })
export class BlockchainRecord {
  @Prop({ required: true, index: true })
  txHash: string;

  @Prop({ required: true, index: true })
  blockNumber: number;

  @Prop({ required: true, index: true })
  recordType: RecordType;

  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ index: true })
  resourceId?: string;

  @Prop()
  resourceType?: string;

  @Prop()
  amount?: number;

  @Prop()
  currency?: string;

  @Prop()
  stripePaymentIntentId?: string;

  @Prop()
  walletAddress?: string;

  @Prop({ type: Object })
  metadata?: Record<string, any>;
}

export const BlockchainRecordSchema = SchemaFactory.createForClass(BlockchainRecord);
BlockchainRecordSchema.index({ userId: 1, recordType: 1 });
