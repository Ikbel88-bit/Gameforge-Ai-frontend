import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ForumBanDocument = ForumBanMongo & Document;

@Schema({ timestamps: true })
export class ForumBanMongo {
  /**
   * Banned user id (User _id as string).
   */
  @Prop({ required: true })
  userId: string;

  /**
   * Developer/admin who applied the ban (User _id as string).
   */
  @Prop({ required: true })
  bannedBy: string;

  @Prop({ required: false, default: '' })
  reason?: string;

  /**
   * Ban expiration date. If null, ban is permanent until manually removed.
   * Explicit Date type to avoid union ambiguity.
   */
  @Prop({ type: Date, required: false, default: null })
  until?: Date | null;
}

export const ForumBanSchema = SchemaFactory.createForClass(ForumBanMongo);

