import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type TemplatePurchaseSepoliaDocument = HydratedDocument<TemplatePurchaseSepolia>;

@Schema({ timestamps: true })
export class TemplatePurchaseSepolia {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true })
  templateId: string;

  @Prop({ required: true, index: true })
  paymentIntentId: string;

  /** Empty when Sepolia tx was skipped or failed (sheet row still logged like proof-of-play Feuille 1). */
  @Prop({ type: String, default: '' })
  txHash: string;

  @Prop({ type: String, default: '' })
  explorerUrl: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const TemplatePurchaseSepoliaSchema = SchemaFactory.createForClass(TemplatePurchaseSepolia);
TemplatePurchaseSepoliaSchema.index({ userId: 1, createdAt: -1 });
TemplatePurchaseSepoliaSchema.index({ userId: 1, paymentIntentId: 1 }, { unique: true });
