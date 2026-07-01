import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ProjectDiscoveryDocument = ProjectDiscovery & Document;

@Schema({ timestamps: true })
export class ProjectDiscovery {
  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, index: true })
  projectId: string;

  @Prop()
  txHash?: string;

  @Prop()
  explorerUrl?: string;

  @Prop({ type: Object })
  metadata?: Record<string, any>;
}

export const ProjectDiscoverySchema = SchemaFactory.createForClass(ProjectDiscovery);
