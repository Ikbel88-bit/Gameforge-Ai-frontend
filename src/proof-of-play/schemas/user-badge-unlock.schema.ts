import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type UserBadgeUnlockDocument = HydratedDocument<UserBadgeUnlock>;

@Schema({ timestamps: true, versionKey: false })
export class UserBadgeUnlock {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, index: true })
  badgeKey: string;

  /** Display title (e.g. Legend). Persisted for API / frontend. */
  @Prop()
  title?: string;

  /** How the user obtained this badge row: earned from progress vs received as gift. */
  @Prop({ enum: ['earned', 'gifted'], default: 'earned' })
  status?: 'earned' | 'gifted';

  /** Game progress % when the badge was earned (optional; copied on gift to receiver when known). */
  @Prop()
  gameProgressPercent?: number;

  @Prop({ required: true })
  tokenId: number;

  @Prop({ default: 1 })
  amount: number;

  @Prop()
  txHash?: string;

  @Prop()
  explorerUrl?: string;

  /** Sepolia proof-of-play mint (same tx as Google Sheet `linktransaction` / n8n log). */
  @Prop()
  proofPlayTxHash?: string;

  /** Full explorer URL for [proofPlayTxHash] (typically sepolia.etherscan.io). */
  @Prop()
  proofPlayExplorerUrl?: string;

  @Prop()
  note?: string;
}

export const UserBadgeUnlockSchema = SchemaFactory.createForClass(UserBadgeUnlock);
UserBadgeUnlockSchema.index({ userId: 1, badgeKey: 1 }, { unique: true });
