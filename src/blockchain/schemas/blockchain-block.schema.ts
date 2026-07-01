import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type BlockchainBlockDocument = BlockchainBlock & Document;

@Schema({ timestamps: true })
export class BlockchainBlock {
  // Unique by design: one sequential block number.
  @Prop({ required: true, unique: true })
  blockNumber: number;

  @Prop({ required: true })
  prevHash: string;

  @Prop({ required: true })
  hash: string;

  @Prop({ required: true })
  dataHash: string;

  @Prop({ default: Date.now })
  timestamp: Date;

  @Prop({ type: [Object], default: [] })
  transactions: Array<{
    txHash: string;
    recordType: string;
    payload: Record<string, any>;
  }>;
}

export const BlockchainBlockSchema = SchemaFactory.createForClass(BlockchainBlock);
