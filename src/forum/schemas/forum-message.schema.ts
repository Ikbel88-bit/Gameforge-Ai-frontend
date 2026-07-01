import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ForumMessageDocument = ForumMessage & Document;

export type MessageType = 'user' | 'system' | 'bot' | 'announcement';

@Schema({ timestamps: true })
export class ForumMessage {
  @Prop({ required: true, index: true })
  forumId: string;

  @Prop({ required: true, index: true })
  channelId: string;

  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, enum: ['user', 'system', 'bot', 'announcement'], default: 'user' })
  type: MessageType;

  @Prop({ required: true })
  content: string;

  @Prop({ type: [String], default: [] })
  mentions: string[]; // userIds mentionnés

  @Prop({ type: [Object], default: [] })
  attachments: Array<{
    type: 'image' | 'file' | 'link';
    url: string;
    filename?: string;
    size?: number;
  }>;

  @Prop({ type: Object, default: {} })
  embeds: Record<string, any>; // embeds Discord-like

  @Prop({ default: null })
  replyToMessageId: string;

  @Prop({ default: false })
  isEdited: boolean;

  @Prop({ default: null })
  editedAt: Date;

  @Prop({ default: false })
  isDeleted: boolean;

  @Prop({ default: null })
  deletedAt: Date;

  @Prop({ default: null })
  deletedBy: string; // userId qui a supprimé

  @Prop({ type: [Object], default: [] })
  reactions: Array<{
    emoji: string;
    userIds: string[];
    count: number;
  }>;

  @Prop({ type: Object, default: {} })
  metadata: Record<string, any>; // spam score, etc.
}

export const ForumMessageSchema = SchemaFactory.createForClass(ForumMessage);
ForumMessageSchema.index({ forumId: 1, channelId: 1, createdAt: -1 });
ForumMessageSchema.index({ userId: 1, createdAt: -1 });
ForumMessageSchema.index({ mentions: 1 });