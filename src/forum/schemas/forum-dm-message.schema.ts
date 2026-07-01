import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ForumDmMessageDocument = ForumDmMessage & Document;

export type ForumDmMessageType = 'text' | 'image' | 'video' | 'audio' | 'file' | 'system' | 'call';

@Schema({ timestamps: true })
export class ForumDmMessage {
  @Prop({ required: true, index: true })
  conversationId: string;

  @Prop({ required: true, index: true })
  senderId: string;

  @Prop({ required: true, enum: ['text', 'image', 'video', 'audio', 'file', 'system', 'call'], default: 'text' })
  type: ForumDmMessageType;

  @Prop({ type: String, default: '' })
  content: string;

  @Prop({ type: String, default: null })
  mediaUrl?: string | null;

  @Prop({ type: String, default: null })
  mediaMime?: string | null;

  @Prop({ type: String, default: null })
  filename?: string | null;

  @Prop({ type: Number, default: null })
  size?: number | null;

  @Prop({ type: Boolean, default: false })
  isDeleted: boolean;

  @Prop({ type: Date, default: null })
  deletedAt?: Date | null;

  @Prop({ type: String, default: null })
  deletedBy?: string | null;

  @Prop({ type: [Object], default: [] })
  reactions: Array<{ emoji: string; userIds: string[]; count: number }>;

  @Prop({ type: [Object], default: [] })
  translatedContent: Array<{ lang: string; text: string }>;

  @Prop({ type: Object, default: {} })
  metadata: Record<string, any>;
}

export const ForumDmMessageSchema = SchemaFactory.createForClass(ForumDmMessage);
ForumDmMessageSchema.index({ conversationId: 1, createdAt: -1 });
ForumDmMessageSchema.index({ senderId: 1, createdAt: -1 });

