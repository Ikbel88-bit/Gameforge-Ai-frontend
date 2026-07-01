import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CheckoutDto {
  @ApiProperty({
    example: 'price_123',
    description: 'Stripe price ID (use this OR planId)',
    required: false,
  })
  @IsOptional()
  @IsString()
  priceId?: string;

  @ApiProperty({
    example: '64f8a1b2c3d4e5f6a7b8c9d0',
    description: 'Mongo Plan ID (use this OR priceId)',
    required: false,
  })
  @IsOptional()
  @IsString()
  planId?: string;

  @ApiProperty({ example: 'user@example.com', required: false })
  @IsOptional()
  @IsString()
  customerEmail?: string;

  @ApiProperty({
    example: 'score-signal-2026-03',
    description: 'Optional id to correlate with a prior discount signal (Stripe metadata; forwarded to purchase log webhook)',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  discountId?: string;
}
