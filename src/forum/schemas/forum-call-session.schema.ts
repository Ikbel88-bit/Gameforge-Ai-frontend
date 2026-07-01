import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ForumCallSessionDocument = ForumCallSession & Document;

export type ForumCallType = 'voice' | 'video';
export type ForumCallStatus = 'ringing' | 'active' | 'ended' | 'missed' | 'rejected';

@Schema({ timestamps: true })
export class ForumCallSession {
  @Prop({ required: true, index: true })
  callerId: string;

  @Prop({ required: true, index: true })
  calleeId: string;

  @Prop({ required: true, enum: ['voice', 'video'], default: 'voice' })
  callType: ForumCallType;

  @Prop({ required: true, enum: ['ringing', 'active', 'ended', 'missed', 'rejected'], default: 'ringing' })
  status: ForumCallStatus;

  @Prop({ type: Date, default: null })
  startedAt?: Date | null;

  @Prop({ type: Date, default: null })
  endedAt?: Date | null;

  @Prop({ type: Object, default: {} })
  metadata: Record<string, any>;
}

export const ForumCallSessionSchema = SchemaFactory.createForClass(ForumCallSession);
ForumCallSessionSchema.index({ callerId: 1, createdAt: -1 });
ForumCallSessionSchema.index({ calleeId: 1, createdAt: -1 });

