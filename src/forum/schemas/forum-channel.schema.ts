import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ForumChannelDocument = ForumChannel & Document;

export type ChannelType = 'text' | 'voice' | 'announcement' | 'forum';

@Schema({ timestamps: true })
export class ForumChannel {
  @Prop({ required: true, index: true })
  forumId: string;

  /**
   * Optional owning thread/server id when channel is used as a room.
   */
  @Prop({ type: String, required: false, default: null, index: true })
  threadId?: string | null;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true, enum: ['text', 'voice', 'announcement', 'forum'], default: 'text' })
  type: ChannelType;

  @Prop({ default: '' })
  description: string;

  @Prop({ default: 0 })
  position: number;

  @Prop({ type: [String], default: [] })
  allowedRoles: string[]; // roles qui peuvent voir/écrire

  @Prop({ default: true })
  isActive: boolean;

  @Prop({ default: null })
  parentId: string; // pour sous-channels

  @Prop({ default: false })
  isNSFW: boolean;

  @Prop({ default: null })
  slowModeSeconds: number; // limite messages

  @Prop({ type: Object, default: {} })
  settings: Record<string, any>; // config spécifique
}

export const ForumChannelSchema = SchemaFactory.createForClass(ForumChannel);
ForumChannelSchema.index({ forumId: 1, position: 1 });
ForumChannelSchema.index({ forumId: 1, type: 1 });
ForumChannelSchema.index({ threadId: 1, position: 1 });