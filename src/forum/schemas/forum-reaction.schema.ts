import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ForumReactionDocument = ForumReactionMongo & Document;

export const FORUM_REACTION_TYPES = ['like', 'love', 'celebrate', 'insightful', 'helpful'] as const;
export type ForumReactionType = (typeof FORUM_REACTION_TYPES)[number];

@Schema({ timestamps: true })
export class ForumReactionMongo {
  @Prop({ type: Types.ObjectId, ref: 'ForumPostMongo', required: true })
  postId: Types.ObjectId;

  @Prop({ required: true })
  userId: string;

  @Prop({ type: String, enum: FORUM_REACTION_TYPES, required: true })
  type: ForumReactionType;
}

export const ForumReactionSchema = SchemaFactory.createForClass(ForumReactionMongo);
ForumReactionSchema.index({ postId: 1, userId: 1 }, { unique: true });
