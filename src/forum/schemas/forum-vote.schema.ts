import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ForumVoteDocument = ForumVoteMongo & Document;

export type VoteType = 'upvote' | 'downvote';

@Schema({ timestamps: true })
export class ForumVoteMongo {
    /**
     * ID of the user who voted (User _id as string from JWT sub).
     */
    @Prop({ required: true, index: true })
    userId: string;

    /**
     * ID of the post being voted on.
     */
    @Prop({ type: Types.ObjectId, ref: 'ForumPostMongo', required: true, index: true })
    postId: Types.ObjectId;

    /**
     * Type of vote: upvote or downvote.
     */
    @Prop({ required: true, enum: ['upvote', 'downvote'] })
    voteType: VoteType;
}

export const ForumVoteSchema = SchemaFactory.createForClass(ForumVoteMongo);

// Unique index to prevent duplicate votes from the same user on the same post
ForumVoteSchema.index({ userId: 1, postId: 1 }, { unique: true });
