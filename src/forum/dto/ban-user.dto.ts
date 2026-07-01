import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';

export class BanUserDto {
  @ApiProperty({
    description: 'Reason for the ban',
    required: false,
  })
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiProperty({
    description:
      'Ban duration in hours. If omitted or 0, the ban is permanent until manually removed.',
    required: false,
    minimum: 0,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  durationHours?: number;
}

