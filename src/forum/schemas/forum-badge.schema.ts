import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ForumBadgeDocument = ForumBadgeMongo & Document;

@Schema({ timestamps: true })
export class ForumBadgeMongo {
    /**
     * Badge name (e.g., "First Post", "100 Posts", "Helpful").
     */
    @Prop({ required: true, unique: true })
    name: string;

    /**
     * Badge description.
     */
    @Prop({ required: true })
    description: string;

    /**
     * Icon name or emoji for the badge.
     */
    @Prop({ required: true })
    icon: string;

    /**
     * Color hex code for the badge (e.g., "#FFD700" for gold).
     */
    @Prop({ required: true })
    color: string;

    /**
     * Criteria for earning the badge (JSON object).
     * Example: { "type": "postCount", "threshold": 100 }
     */
    @Prop({ type: Object, required: true })
    criteria: Record<string, any>;

    /**
     * Display order (lower numbers appear first).
     */
    @Prop({ default: 0 })
    order: number;

    /**
     * Whether the badge is currently active/available.
     */
    @Prop({ default: true })
    isActive: boolean;
}

export const ForumBadgeSchema = SchemaFactory.createForClass(ForumBadgeMongo);
ForumBadgeSchema.index({ order: 1 });
