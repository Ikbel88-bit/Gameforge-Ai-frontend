import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ForumPollDocument = ForumPollMongo & Document;

@Schema({ timestamps: true })
export class ForumPollMongo {
  /**
   * Thread where the poll is posted (like Messenger poll in a conversation).
   */
  @Prop({ type: Types.ObjectId, ref: 'ForumThreadMongo', required: true, index: true })
  threadId: Types.ObjectId;

  /**
   * Optional: attach poll to a specific post (e.g. first post of thread).
   */
  @Prop({ type: Types.ObjectId, ref: 'ForumPostMongo', required: false, default: null })
  postId?: Types.ObjectId | null;

  /**
   * Poll question (e.g. "Avez-vous acheté le jeu ?").
   */
  @Prop({ required: true })
  question: string;

  /**
   * Choices (e.g. ["Oui", "Non", "Pas encore"]). Min 2, max 10.
   */
  @Prop({ type: [{ text: String }], required: true })
  choices: Array<{ text: string }>;

  /**
   * User who created the poll (userId from JWT sub).
   */
  @Prop({ required: true, index: true })
  createdBy: string;
}

export const ForumPollSchema = SchemaFactory.createForClass(ForumPollMongo);
ForumPollSchema.index({ threadId: 1 });
ForumPollSchema.index({ threadId: 1, createdAt: -1 });
