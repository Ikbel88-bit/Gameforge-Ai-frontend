import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ForumMusicTrackDocument = ForumMusicTrack & Document;

@Schema({ _id: false })
export class ForumMusicTrack {
  @Prop({ required: true })
  title: string;

  @Prop({ required: true })
  url: string;

  @Prop({ default: '', index: true })
  urlHash?: string;

  @Prop({ required: true })
  duration: number; // en secondes

  @Prop({ required: true })
  thumbnail: string;

  @Prop({ required: true })
  requestedBy: string; // userId

  @Prop({ default: '' })
  artist: string;

  @Prop({ default: '' })
  platform: string; // youtube, spotify, etc.

  @Prop({ type: Object, default: {} })
  metadata: Record<string, any>; // données supplémentaires
}

const ForumMusicTrackSchema = SchemaFactory.createForClass(ForumMusicTrack);

@Schema({ timestamps: true })
export class ForumMusicQueue {
  @Prop({ required: true, index: true })
  forumId: string;

  @Prop({ required: true, index: true })
  channelId: string;

  @Prop({ type: [ForumMusicTrackSchema], default: [] })
  tracks: ForumMusicTrack[];

  @Prop({ default: 0 })
  currentIndex: number;

  @Prop({ default: false })
  isPlaying: boolean;

  @Prop({ default: false })
  isPaused: boolean;

  @Prop({ default: 1.0 })
  volume: number; // 0.0 à 2.0

  @Prop({ default: 'off' })
  loopMode: 'off' | 'single' | 'queue';

  @Prop({ default: null })
  voiceChannelId: string;

  @Prop({ type: Object, default: {} })
  settings: {
    maxQueueLength?: number;
    allowDuplicates?: boolean;
    autoPlay?: boolean;
    defaultVolume?: number;
  };
}

export const ForumMusicQueueSchema = SchemaFactory.createForClass(ForumMusicQueue);
ForumMusicQueueSchema.index({ forumId: 1, channelId: 1 }, { unique: true });