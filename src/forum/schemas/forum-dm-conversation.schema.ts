import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ForumDmConversationDocument = ForumDmConversation & Document;

@Schema({ timestamps: true })
export class ForumDmConversation {
  @Prop({ type: [String], required: true, index: true })
  participantIds: string[]; // 2 participants (user ids)

  @Prop({ type: String, default: null, index: true })
  lastMessageId?: string | null;

  @Prop({ type: Date, default: null, index: true })
  lastMessageAt?: Date | null;

  @Prop({ type: [String], default: [] })
  mutedBy: string[]; // user ids

  @Prop({ type: [String], default: [] })
  hiddenBy: string[]; // user ids (archive/hide)
}

export const ForumDmConversationSchema = SchemaFactory.createForClass(ForumDmConversation);
ForumDmConversationSchema.index({ participantIds: 1 }, { name: 'dm_participants_idx' });
