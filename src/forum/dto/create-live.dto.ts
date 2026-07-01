import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateLiveDto {
  @ApiProperty({ description: 'Live title' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(120)
  title: string;

  @ApiPropertyOptional({ description: 'Live description' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ description: 'Optional forumId (workspace) to attach this live to' })
  @IsOptional()
  @IsString()
  forumId?: string;
}

