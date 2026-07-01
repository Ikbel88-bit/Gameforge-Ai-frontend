import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ForumSubscriptionDocument = ForumSubscriptionMongo & Document;

@Schema({ timestamps: true })
export class ForumSubscriptionMongo {
  @Prop({ required: true })
  userId: string;

  @Prop({ type: Types.ObjectId, ref: 'ForumThreadMongo', required: true })
  threadId: Types.ObjectId;
}

export const ForumSubscriptionSchema = SchemaFactory.createForClass(ForumSubscriptionMongo);
ForumSubscriptionSchema.index({ userId: 1, threadId: 1 }, { unique: true });
ForumSubscriptionSchema.index({ threadId: 1 }); // for getThreadSubscribers query
