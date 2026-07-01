import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ForumPollVoteDocument = ForumPollVoteMongo & Document;

@Schema({ timestamps: true })
export class ForumPollVoteMongo {
  /**
   * Poll being voted on.
   */
  @Prop({ type: Types.ObjectId, ref: 'ForumPollMongo', required: true, index: true })
  pollId: Types.ObjectId;

  /**
   * User who voted (userId from JWT sub).
   */
  @Prop({ required: true, index: true })
  userId: string;

  /**
   * Index of the chosen option in poll.choices (0-based).
   */
  @Prop({ required: true, min: 0 })
  choiceIndex: number;
}

export const ForumPollVoteSchema = SchemaFactory.createForClass(ForumPollVoteMongo);
ForumPollVoteSchema.index({ pollId: 1, userId: 1 }, { unique: true });
