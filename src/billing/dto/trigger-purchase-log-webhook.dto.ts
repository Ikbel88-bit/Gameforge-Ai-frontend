import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class TriggerPurchaseLogWebhookDto {
  @ApiProperty({
    enum: ['template', 'subscription'],
    example: 'template',
    description:
      'template = Unity template Mongo _id (prix catalogue en DB, ou listPriceCentsOverride). subscription = Plan Mongo _id ou Stripe price_xxx. Le webhook n8n reçoit aussi sheetFeuille3 { user_id, product_id, old_price, new_price, billing_id } pour une feuille type « Feuille 3 ».',
  })
  @IsIn(['template', 'subscription'])
  purchaseType: 'template' | 'subscription';

  @ApiProperty({
    example: '674a1b2c3d4e5f6789abcdef',
    description:
      'Template: MongoDB id of the template. Subscription: MongoDB id of Plan OR Stripe price id (price_xxx).',
  })
  @IsString()
  productId: string;

  @ApiPropertyOptional({
    example: 10,
    description:
      'Optional. Discount % for this request only (0–100). If omitted, uses user.scoreDiscountPercent from DB (0 = no discount).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  discountPercentOverride?: number;

  @ApiPropertyOptional({
    example: 999,
    description:
      'Optional (template only). List price in cents; use 0 for free templates. If omitted, uses DB template price (0 allowed).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100_000_000)
  listPriceCentsOverride?: number;
}
