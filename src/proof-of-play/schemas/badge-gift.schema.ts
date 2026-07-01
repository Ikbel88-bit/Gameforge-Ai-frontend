import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type BadgeGiftDocument = HydratedDocument<BadgeGift>;

@Schema({ timestamps: true, versionKey: false })
export class BadgeGift {
  @Prop({ required: true, index: true })
  fromUserId: string;

  @Prop({ required: true, index: true })
  toUserId: string;

  @Prop({ required: true, index: true })
  badgeKey: string;

  @Prop()
  title?: string;

  @Prop({ required: true })
  tokenId: number;

  @Prop({ default: 1 })
  amount: number;

  @Prop({ default: false })
  onchainTransferSuccess: boolean;

  @Prop()
  txHash?: string;

  @Prop()
  explorerUrl?: string;

  @Prop()
  onchainError?: string;
}

export const BadgeGiftSchema = SchemaFactory.createForClass(BadgeGift);
