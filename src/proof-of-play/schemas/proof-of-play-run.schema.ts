import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type ProofOfPlayRunDocument = HydratedDocument<ProofOfPlayRun>;

@Schema({ timestamps: true, versionKey: false })
export class ProofOfPlayRun {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ default: false })
  eligible: boolean;

  @Prop({ default: 0 })
  score: number;

  @Prop({ default: 0 })
  totalPlaytimeSeconds: number;

  @Prop({ default: 0 })
  forumEngagementScore: number;

  @Prop({ default: false })
  proofMintSuccess: boolean;

  @Prop()
  proofTxHash?: string;

  @Prop()
  proofTokenId?: string;

  @Prop()
  proofExplorerUrl?: string;

  @Prop()
  proofMintError?: string;

  @Prop({ type: Object })
  payload?: Record<string, unknown>;
}

export const ProofOfPlayRunSchema = SchemaFactory.createForClass(ProofOfPlayRun);
