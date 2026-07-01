import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';

export type ForumReportTargetType = 'thread' | 'post';
export type ForumReportReason = 'spam' | 'off_topic' | 'toxicity' | 'harassment' | 'other';

/** Map common French reason labels to enum values. Export for use in deprecated reportPost endpoint. */
export const REPORT_REASON_MAP: Record<string, ForumReportReason> = {
  harcèlement: 'harassment',
  harassment: 'harassment',
  spam: 'spam',
  off_topic: 'off_topic',
  hors_sujet: 'off_topic',
  toxicity: 'toxicity',
  toxicité: 'toxicity',
  other: 'other',
  autre: 'other',
};

export class CreateReportDto {
  @ApiProperty({
    description: 'Type of target being reported',
    enum: ['thread', 'post'],
    example: 'post',
  })
  @IsString()
  @IsIn(['thread', 'post'])
  targetType: ForumReportTargetType;

  @ApiProperty({
    description: 'ID of the thread or post being reported',
    example: '507f1f77bcf86cd799439011',
  })
  @IsString()
  targetId: string;

  @ApiProperty({
    description: 'Reason for the report (spam, off_topic, toxicity, harassment, other). French labels like "Harcèlement" are mapped automatically.',
    enum: ['spam', 'off_topic', 'toxicity', 'harassment', 'other'],
    example: 'spam',
  })
  @Transform(({ value }) => (typeof value === 'string' ? REPORT_REASON_MAP[value.toLowerCase().trim()] ?? value : value))
  @IsString()
  @IsEnum(['spam', 'off_topic', 'toxicity', 'harassment', 'other'])
  reason: ForumReportReason;

  @ApiProperty({
    description: 'Optional comment from the reporter',
    required: false,
    maxLength: 1000,
    example: 'This post contains inappropriate content',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string;
}
