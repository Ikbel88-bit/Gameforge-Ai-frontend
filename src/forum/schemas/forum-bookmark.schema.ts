import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ForumBookmarkDocument = ForumBookmarkMongo & Document;

@Schema({ timestamps: true })
export class ForumBookmarkMongo {
    /**
     * User ID who created the bookmark.
     */
    @Prop({ required: true, index: true })
    userId: string;

    /**
     * Post ID that was bookmarked.
     */
    @Prop({ type: Types.ObjectId, ref: 'ForumPostMongo', required: true, index: true })
    postId: Types.ObjectId;

    /**
     * Thread ID (denormalized for easier querying).
     */
    @Prop({ type: Types.ObjectId, ref: 'ForumThreadMongo', required: true })
    threadId: Types.ObjectId;

    /**
     * Optional personal note about the bookmark.
     */
    @Prop({ type: String, required: false, default: null })
    note?: string | null;
}

export const ForumBookmarkSchema = SchemaFactory.createForClass(ForumBookmarkMongo);

// Unique index to prevent duplicate bookmarks
ForumBookmarkSchema.index({ userId: 1, postId: 1 }, { unique: true });
