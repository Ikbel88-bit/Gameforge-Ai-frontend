import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

/** Test / demo body: sent to your n8n Webhook so the IF node can read data.play.* and data.forum.* */
export class TriggerN8nWebhookDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  score?: number;

  /** Overall game completion 0–100; used for progress badges (replaces score-based tiers). */
  @ApiPropertyOptional({
    example: 87,
    description: 'Game progress percent (0–100). Badges use tier ranges on this value.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  gameProgress?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(86400 * 365)
  totalPlaytimeSeconds?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  forumEngagementScore?: number;

  @IsOptional()
  @IsString()
  projectId?: string;

  @IsOptional()
  @IsString()
  gameName?: string;

  /** Correlates with Stripe / Sheets “signal”; forwarded at root for Google Sheets mapping (user_id / discount_id / discount_count). */
  @ApiPropertyOptional({
    example: 'score-signal-2026-03',
    description:
      'Optional. Included in the JSON sent to n8n so the IF → Google Sheets branch can fill discount_id.',
    maxLength: 500,
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  discountId?: string;

  /** Same as discountId (snake_case) for clients / n8n expressions using body.discount_id. */
  @ApiPropertyOptional({ example: 'score-signal-2026-03', maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  discount_id?: string;

  @ApiPropertyOptional({
    example: 1,
    description:
      'Optional. Number of discounts (e.g. remaining or applied); mapped to discount_count in Sheets.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  discountCount?: number;

  /** Same as discountCount (snake_case). */
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  discount_count?: number;
}
