import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type Feuille1EntryDocument = Feuille1Entry & Document;

/** One row from Google Sheet « Feuille 1 » (n8n → internal/dashboard). */
@Schema({ collection: 'feuille1_entries', timestamps: true })
export class Feuille1Entry {
  @Prop({ required: true, index: true })
  userId: string;

  /** ISO date string or Date from sheet */
  @Prop({ required: true })
  date: Date;

  @Prop({ required: true })
  score: number;

  @Prop({ required: true, index: true })
  txHash: string;

  @Prop({ required: true })
  statut: string;

  @Prop({ default: '' })
  erreur?: string;
}

export const Feuille1EntrySchema = SchemaFactory.createForClass(Feuille1Entry);
Feuille1EntrySchema.index({ txHash: 1, userId: 1 }, { unique: true });
