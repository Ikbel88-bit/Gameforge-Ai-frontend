import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ForumCallSignalDocument = ForumCallSignal & Document;

export type ForumCallSignalType = 'offer' | 'answer' | 'ice' | 'hangup' | 'ring' | 'accept' | 'reject';

@Schema({ timestamps: true })
export class ForumCallSignal {
  @Prop({ required: true, index: true })
  callId: string;

  @Prop({ required: true, index: true })
  fromUserId: string;

  @Prop({ required: true, index: true })
  toUserId: string;

  @Prop({ required: true, enum: ['offer', 'answer', 'ice', 'hangup', 'ring', 'accept', 'reject'] })
  type: ForumCallSignalType;

  @Prop({ type: Object, default: {} })
  payload: Record<string, any>;
}

export const ForumCallSignalSchema = SchemaFactory.createForClass(ForumCallSignal);
ForumCallSignalSchema.index({ callId: 1, createdAt: 1 });
ForumCallSignalSchema.index({ toUserId: 1, createdAt: -1 });

