import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ForumLiveSessionDocument = ForumLiveSession & Document;

export type ForumLiveStatus = 'scheduled' | 'live' | 'ended';

@Schema({ timestamps: true })
export class ForumLiveSession {
  @Prop({ required: true, index: true })
  hostId: string;

  @Prop({ type: String, default: null, index: true })
  forumId?: string | null; // optional: tie to a forum workspace

  @Prop({ required: true })
  title: string;

  @Prop({ type: String, default: '' })
  description: string;

  @Prop({ type: String, enum: ['scheduled', 'live', 'ended'], default: 'scheduled' })
  status: ForumLiveStatus;

  // Streaming URLs/keys are provider-dependent (RTMP ingest, HLS playback).
  // We store placeholders so you can connect any provider later (Cloudflare Stream, Mux, Livepeer, AWS IVS...).
  @Prop({ type: String, default: null })
  ingestUrl?: string | null;

  @Prop({ type: String, default: null })
  streamKey?: string | null;

  @Prop({ type: String, default: null })
  playbackUrl?: string | null;

  @Prop({ type: Date, default: null })
  scheduledAt?: Date | null;

  @Prop({ type: Date, default: null })
  startedAt?: Date | null;

  @Prop({ type: Date, default: null })
  endedAt?: Date | null;

  @Prop({ type: [String], default: [] })
  viewerIds: string[];

  @Prop({ type: Object, default: {} })
  metadata: Record<string, any>;
}

export const ForumLiveSessionSchema = SchemaFactory.createForClass(ForumLiveSession);
ForumLiveSessionSchema.index({ hostId: 1, createdAt: -1 });
ForumLiveSessionSchema.index({ forumId: 1, createdAt: -1 });

