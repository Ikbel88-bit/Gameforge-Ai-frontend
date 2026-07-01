import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class GiftBadgeDto {
  @ApiProperty({ description: 'Receiver user id (Mongo _id)' })
  @IsString()
  toUserId: string;

  @ApiProperty({ description: 'Badge key, e.g. games_5 or score_5000' })
  @IsString()
  badgeKey: string;
}
