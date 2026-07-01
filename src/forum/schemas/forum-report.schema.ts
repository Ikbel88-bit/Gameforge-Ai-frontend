import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ForumReportStatus = 'pending' | 'reviewed' | 'dismissed';
export type ForumReportTargetType = 'thread' | 'post';
export type ForumReportReason = 'spam' | 'off_topic' | 'toxicity' | 'harassment' | 'other';

export type ForumReportDocument = ForumReportMongo & Document;

@Schema({ timestamps: true })
export class ForumReportMongo {
  @Prop({ required: true, enum: ['thread', 'post'] })
  targetType: ForumReportTargetType;

  @Prop({ required: true })
  targetId: string;

  @Prop({ required: true })
  reporterId: string;

  @Prop({ type: String, required: false, default: null, index: true })
  threadId?: string | null;

  @Prop({ type: String, required: false, default: null, index: true })
  ownerId?: string | null;

  @Prop({ type: String, required: false, default: null })
  targetAuthorId?: string | null;

  @Prop({ required: true, enum: ['spam', 'off_topic', 'toxicity', 'harassment', 'other'] })
  reason: ForumReportReason;

  @Prop({ type: String, required: false, default: null })
  comment?: string | null;

  @Prop({ required: true, default: 'pending' })
  status: ForumReportStatus;

  @Prop({ type: String, required: false, default: null })
  moderatorId?: string | null;

  @Prop({ type: Date, required: false, default: null })
  resolvedAt?: Date | null;

  @Prop({ type: String, required: false, default: null })
  modNote?: string | null;

  /** Duration in hours suggested by Gemini AI (0 = permanent ban, null = no ban suggested) */
  @Prop({ type: Number, required: false, default: null })
  aiSuggestedBanHours?: number | null;

  /** Actual ban duration applied by moderator (0 = permanent ban, null = no ban applied) */
  @Prop({ type: Number, required: false, default: null })
  appliedBanHours?: number | null;
}

export const ForumReportSchema = SchemaFactory.createForClass(ForumReportMongo);

