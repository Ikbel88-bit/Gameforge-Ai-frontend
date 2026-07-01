import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ForumPostDocument = ForumPostMongo & Document;

export type ForumPostStatus = 'pending' | 'approved' | 'rejected';

@Schema({ timestamps: true })
export class ForumPostMongo {
  @Prop({ type: Types.ObjectId, ref: 'ForumThreadMongo', required: true })
  threadId: Types.ObjectId;

  /**
   * Optional room/channel id inside a thread (Discord-like rooms per thread/server).
   */
  @Prop({ type: String, required: false, default: null })
  roomId?: string | null;

  /** Who authored the post: user or bot. */
  @Prop({ type: String, required: true, default: 'user', enum: ['user', 'bot'] })
  authorType: 'user' | 'bot';

  /** Optional bot display name when authorType=bot. */
  @Prop({ type: String, required: false, default: null })
  botName?: string | null;

  /**
   * ID of the user author (User _id as string from JWT sub).
   */
  @Prop({ required: true })
  authorId: string;

  @Prop({ required: true })
  content: string;

  /**
   * Moderation status for the post (pending/approved/rejected).
   */
  @Prop({ required: true, default: 'approved' })
  status: ForumPostStatus;

  /**
   * Optional reason when the post is rejected by a developer/moderator.
   * Explicit String type to avoid union ambiguity.
   */
  @Prop({ type: String, required: false, default: null })
  rejectionReason?: string | null;

  /**
   * Optional media URL (image or video) attached to the post.
   */
  @Prop({ type: String, required: false, default: null })
  mediaUrl?: string | null;

  /**
   * Media type when mediaUrl is set (image, video, audio, or generic file).
   */
  @Prop({ type: String, required: false, default: null })
  mediaType?: 'image' | 'video' | 'audio' | 'file' | null;

  /**
   * Soft delete flag (post hidden but kept in DB).
   */
  @Prop({ default: false })
  isDeleted: boolean;

  /**
   * Set when the post was last edited (author or mod).
   */
  @Prop({ type: Date, required: false, default: null })
  editedAt?: Date | null;

  /**
   * Optional: reply to a specific post (parent post id).
   */
  @Prop({ type: Types.ObjectId, ref: 'ForumPostMongo', required: false, default: null })
  parentPostId?: Types.ObjectId | null;

  /**
   * Optional: quoted post (when user cites another message). Post id and snippet.
   */
  @Prop({ type: Types.ObjectId, ref: 'ForumPostMongo', required: false, default: null })
  quotedPostId?: Types.ObjectId | null;

  @Prop({ type: String, required: false, default: null })
  quotedContent?: string | null;

  /**
   * Edit history: previous content + date (last 10 edits kept).
   */
  @Prop({
    type: [{ content: String, editedAt: Date }],
    default: [],
    select: true,
  })
  contentHistory?: Array<{ content: string; editedAt: Date }>;

  /**
   * Whether this post is marked as the accepted answer (best answer).
   */
  @Prop({ default: false })
  isAccepted: boolean;

  /**
   * Whether this post is pinned by the thread owner.
   */
  @Prop({ default: false })
  isPinned?: boolean;

  /**
   * Toxicity verdict from AI analysis (ACCEPTABLE, MODERATE, TOXIC).
   * Used by dev/admin to display toxicity icon.
   */
  @Prop({ type: String, required: false, default: null, enum: ['ACCEPTABLE', 'MODERATE', 'TOXIC'] })
  toxicityVerdict?: 'ACCEPTABLE' | 'MODERATE' | 'TOXIC' | null;

  /**
   * When toxicity was last analyzed (for cache/display).
   */
  @Prop({ type: Date, required: false, default: null })
  toxicityAnalyzedAt?: Date | null;

  /**
   * Cache for translations: stores translated content by language code.
   * Format: { lang: string, text: string }[]
   */
  @Prop({
    type: [{ lang: String, text: String }],
    default: [],
    select: true,
  })
  translatedContent?: Array<{ lang: string; text: string }>;
}

export const ForumPostSchema = SchemaFactory.createForClass(ForumPostMongo);
ForumPostSchema.index({ content: 'text' });
ForumPostSchema.index({ threadId: 1, parentPostId: 1 });
ForumPostSchema.index({ threadId: 1, roomId: 1, createdAt: 1 });

