import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ForumThreadInviteDocument = ForumThreadInviteMongo & Document;

export type ThreadInviteStatus = 'pending' | 'accepted' | 'declined';
export type ThreadInviteKind = 'invite' | 'join_request';

@Schema({ timestamps: true })
export class ForumThreadInviteMongo {
  @Prop({ type: Types.ObjectId, ref: 'ForumThreadMongo', required: true, index: true })
  threadId: Types.ObjectId;

  @Prop({ required: true, index: true })
  inviterId: string;

  @Prop({ required: true, index: true })
  inviteeId: string;

  @Prop({ required: true, enum: ['invite', 'join_request'], default: 'invite', index: true })
  kind: ThreadInviteKind;

  @Prop({ required: true, enum: ['pending', 'accepted', 'declined'], default: 'pending', index: true })
  status: ThreadInviteStatus;

  @Prop({ type: String, required: false, default: null })
  responderId?: string | null;
}

export const ForumThreadInviteSchema = SchemaFactory.createForClass(ForumThreadInviteMongo);
ForumThreadInviteSchema.index({ threadId: 1, inviteeId: 1, status: 1 });
ForumThreadInviteSchema.index({ inviteeId: 1, status: 1, createdAt: -1 });

