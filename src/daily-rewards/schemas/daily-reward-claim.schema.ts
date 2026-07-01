import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type DailyRewardClaimDocument = DailyRewardClaim & Document;

@Schema({ timestamps: true })
export class DailyRewardClaim {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true })
  rewardType: string;

  @Prop({ required: true })
  amount: number;

  @Prop()
  txHash?: string;

  @Prop()
  explorerUrl?: string;

  @Prop({ type: Object })
  metadata?: Record<string, any>;
}

export const DailyRewardClaimSchema = SchemaFactory.createForClass(DailyRewardClaim);
