import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';

export class PatchVoiceChannelStateDto {
  @ApiPropertyOptional({ description: 'Micro coupé (les autres ne t’entendent pas)' })
  @IsOptional()
  @IsBoolean()
  muted?: boolean;

  @ApiPropertyOptional({ description: 'Sourd : coupe le son entrant (souvent force muted)' })
  @IsOptional()
  @IsBoolean()
  deafened?: boolean;
}
