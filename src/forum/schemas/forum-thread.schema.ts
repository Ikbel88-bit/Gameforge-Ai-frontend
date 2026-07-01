import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ForumThreadDocument = ForumThreadMongo & Document;

@Schema({ timestamps: true })
export class ForumThreadMongo {
  @Prop({ required: true })
  title: string;

  @Prop({ required: false, default: '' })
  description?: string;

  /**
   * Optional reference to a game project id (string) to link the discussion to a game.
   * Use explicit type to avoid union ambiguity for NestJS/Mongoose.
   */
  @Prop({ type: String, required: false, default: null })
  gameId?: string | null;

  /**
   * ID of the user who created the thread (User _id as string).
   */
  @Prop({ required: true })
  createdBy: string;

  /** Members of this thread/server (Discord-like). Creator is added on create. */
  @Prop({ type: [String], default: [] })
  memberIds: string[];

  @Prop({ type: [String], default: [] })
  tags: string[];

  @Prop({ default: false })
  isLocked: boolean;

  @Prop({ default: false })
  isPinned: boolean;

  /** Optional cover image URL for the thread (uploaded via multipart on create). */
  @Prop({ type: String, required: false, default: null })
  coverPhoto?: string | null;

  /**
   * Category ID for organizing threads into sections.
   */
  @Prop({ type: Types.ObjectId, ref: 'ForumCategoryMongo', required: false, default: null })
  categoryId?: Types.ObjectId | null;

  /**
   * ID of the post marked as the accepted answer (best answer).
   */
  @Prop({ type: Types.ObjectId, ref: 'ForumPostMongo', required: false, default: null })
  acceptedAnswerId?: Types.ObjectId | null;

  /**
   * When the answer was accepted.
   */
  @Prop({ type: Date, required: false, default: null })
  acceptedAt?: Date | null;

  /**
   * Number of times the thread has been viewed.
   */
  @Prop({ default: 0 })
  viewCount: number;

  /**
   * Trending score (calculated periodically based on activity).
   */
  @Prop({ default: 0 })
  trendingScore: number;
}

export const ForumThreadSchema = SchemaFactory.createForClass(ForumThreadMongo);
ForumThreadSchema.index({ title: 'text', description: 'text', tags: 'text' });
ForumThreadSchema.index({ categoryId: 1 });
ForumThreadSchema.index({ viewCount: -1 });
ForumThreadSchema.index({ trendingScore: -1 });

