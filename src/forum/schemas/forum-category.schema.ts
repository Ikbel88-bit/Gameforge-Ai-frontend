import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ForumCategoryDocument = ForumCategoryMongo & Document;

@Schema({ timestamps: true })
export class ForumCategoryMongo {
    /**
     * Category name (e.g., "General Discussion", "Support", "Development").
     */
    @Prop({ required: true })
    name: string;

    /**
     * Category description.
     */
    @Prop({ required: false, default: '' })
    description?: string;

    /**
     * URL-friendly slug for the category.
     */
    @Prop({ required: true, unique: true })
    slug: string;

    /**
     * Optional icon name or emoji for the category.
     */
    @Prop({ type: String, required: false, default: null })
    icon?: string | null;

    /**
     * Optional color hex code for the category (e.g., "#FF5733").
     */
    @Prop({ type: String, required: false, default: null })
    color?: string | null;

    /**
     * Parent category ID for nested subcategories.
     */
    @Prop({ type: Types.ObjectId, ref: 'ForumCategoryMongo', required: false, default: null })
    parentCategoryId?: Types.ObjectId | null;

    /**
     * Display order (lower numbers appear first).
     */
    @Prop({ default: 0 })
    order: number;

    /**
     * Whether the category is visible to users.
     */
    @Prop({ default: true })
    isVisible: boolean;

    /**
     * ID of the user who created the category (admin/dev).
     */
    @Prop({ required: true })
    createdBy: string;
}

export const ForumCategorySchema = SchemaFactory.createForClass(ForumCategoryMongo);
// slug already has unique: true which creates an index; no duplicate needed
ForumCategorySchema.index({ parentCategoryId: 1 });
ForumCategorySchema.index({ order: 1 });
