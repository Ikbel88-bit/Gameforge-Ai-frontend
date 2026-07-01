import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ForumVoiceSignalDocument = ForumVoiceSignal & Document;

/** Signaling for voice-channel WebRTC (mesh) + screen-share presence. */
export type ForumVoiceSignalType =
  | 'offer'
  | 'answer'
  | 'ice'
  | 'screen_share_start'
  | 'screen_share_stop';

@Schema({ timestamps: true })
export class ForumVoiceSignal {
  @Prop({ required: true, index: true })
  forumId: string;

  @Prop({ required: true, index: true })
  channelId: string;

  @Prop({ required: true, index: true })
  fromUserId: string;

  /** Target peer user id, or __broadcast__ for everyone in the channel. */
  @Prop({ required: true, index: true })
  toUserId: string;

  @Prop({
    required: true,
    enum: ['offer', 'answer', 'ice', 'screen_share_start', 'screen_share_stop'],
  })
  type: ForumVoiceSignalType;

  @Prop({ type: Object, default: {} })
  payload: Record<string, any>;
}

export const ForumVoiceSignalSchema = SchemaFactory.createForClass(ForumVoiceSignal);
ForumVoiceSignalSchema.index({ forumId: 1, channelId: 1, toUserId: 1, createdAt: 1 });
ForumVoiceSignalSchema.index({ forumId: 1, channelId: 1, createdAt: -1 });
