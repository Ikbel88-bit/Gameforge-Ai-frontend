import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ForumUserBadgeDocument = ForumUserBadgeMongo & Document;

@Schema({ timestamps: true })
export class ForumUserBadgeMongo {
    /**
     * User ID who earned the badge.
     */
    @Prop({ required: true, index: true })
    userId: string;

    /**
     * Badge ID that was earned.
     */
    @Prop({ type: Types.ObjectId, ref: 'ForumBadgeMongo', required: true, index: true })
    badgeId: Types.ObjectId;

    /**
     * When the badge was awarded.
     */
    @Prop({ type: Date, default: () => new Date() })
    awardedAt: Date;
}

export const ForumUserBadgeSchema = SchemaFactory.createForClass(ForumUserBadgeMongo);

// Unique index to prevent duplicate badge awards
ForumUserBadgeSchema.index({ userId: 1, badgeId: 1 }, { unique: true });
