import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateThreadDto {
  @ApiProperty({ description: 'Thread title', maxLength: 255, required: false })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  title?: string;

  @ApiProperty({ description: 'Thread description', maxLength: 1024, required: false })
  @IsOptional()
  @IsString()
  @MaxLength(1024)
  description?: string;

  @ApiProperty({ description: 'Related game project id', required: false })
  @IsOptional()
  @IsString()
  gameId?: string;

  @ApiProperty({ description: 'Tags', type: [String], required: false })
  @IsOptional()
  tags?: string[];
}
