import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type UserWalletDocument = UserWallet & Document;

@Schema({ timestamps: true })
export class UserWallet {
  @Prop({ required: true, unique: true, index: true })
  userId: string;

  @Prop({ required: true })
  walletAddress: string;

  @Prop({ default: 'ethereum' })
  chain: string;
}

export const UserWalletSchema = SchemaFactory.createForClass(UserWallet);
