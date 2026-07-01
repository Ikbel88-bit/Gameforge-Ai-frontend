import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ForumUserStatsDocument = ForumUserStatsMongo & Document;

@Schema({ timestamps: true })
export class ForumUserStatsMongo {
    /**
     * User ID (User _id as string).
     */
    @Prop({ required: true, unique: true, index: true })
    userId: string;

    /**
     * Total number of threads created by the user.
     */
    @Prop({ default: 0 })
    threadCount: number;

    /**
     * Total number of posts created by the user.
     */
    @Prop({ default: 0 })
    postCount: number;

    /**
     * Total number of reactions received on user's posts.
     */
    @Prop({ default: 0 })
    reactionCount: number;

    /**
     * Number of accepted answers (posts marked as best answer).
     */
    @Prop({ default: 0 })
    acceptedAnswerCount: number;

    /**
     * Total reputation points (calculated from votes, reactions, accepted answers).
     */
    @Prop({ default: 0 })
    reputationPoints: number;

    /**
     * Number of helpful votes received (upvotes on posts).
     */
    @Prop({ default: 0 })
    helpfulVotes: number;

    /**
     * Total votes given by the user.
     */
    @Prop({ default: 0 })
    totalVotesGiven: number;

    /**
     * Last time the user was active in the forum.
     */
    @Prop({ type: Date, required: false, default: null })
    lastActiveAt?: Date | null;

    /**
     * When the user first joined the forum (created first thread/post).
     */
    @Prop({ type: Date, default: () => new Date() })
    joinedAt: Date;
}

export const ForumUserStatsSchema = SchemaFactory.createForClass(ForumUserStatsMongo);
ForumUserStatsSchema.index({ reputationPoints: -1 });
ForumUserStatsSchema.index({ lastActiveAt: -1 });
