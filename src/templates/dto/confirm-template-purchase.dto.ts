import { Type } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class ConfirmTemplatePurchaseDto {
  @IsString()
  @MaxLength(120)
  paymentIntentId: string;

  /** Progress badge key used for discount (must match PaymentIntent metadata). */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  badgeKey?: string;

  /** @deprecated use badgeKey */
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  useLegendBadge?: boolean;
}
