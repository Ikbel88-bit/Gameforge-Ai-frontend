import { Type } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateTemplatePurchaseSheetDto {
  /** Progress badge key, e.g. progress_hardcore — discount 5/10/15/20% by tier. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  badgeKey?: string;

  /** @deprecated use badgeKey=progress_legend */
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  useLegendBadge?: boolean;
}
