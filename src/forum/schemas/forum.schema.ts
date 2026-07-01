import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ForumDocument = Forum & Document;

@Schema({ timestamps: true })
export class Forum {
  @Prop({ required: true })
  name: string;

  @Prop({ default: '' })
  description: string;

  @Prop({ required: true })
  ownerId: string; // userId du propriétaire

  @Prop({ type: [String], default: [] })
  adminIds: string[]; // userIds des admins

  @Prop({ default: true })
  isPublic: boolean;

  @Prop({ default: '' })
  icon: string;

  @Prop({ default: '' })
  banner: string;

  @Prop({ type: Object, default: {} })
  settings: {
    allowInvites?: boolean;
    requireVerification?: boolean;
    maxChannels?: number;
    defaultChannelId?: string;
  };

  @Prop({ type: Object, default: {} })
  stats: {
    memberCount?: number;
    channelCount?: number;
    messageCount?: number;
  };

  @Prop({ type: [String], default: [] })
  memberIds: string[];
}

export const ForumSchema = SchemaFactory.createForClass(Forum);
ForumSchema.index({ ownerId: 1 });
ForumSchema.index({ isPublic: 1 });
ForumSchema.index({ memberIds: 1 });