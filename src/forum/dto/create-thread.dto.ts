import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateThreadDto {
  @ApiProperty({
    description: 'Thread/server name (stored internally as title for compatibility)',
    maxLength: 255,
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @ApiProperty({ description: 'Thread title (legacy field)', maxLength: 255, required: false })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  title?: string;

  @ApiProperty({ description: 'First message content (legacy)', maxLength: 5000, required: false })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  content?: string;

  @ApiProperty({
    description: 'Optional description of the thread',
    maxLength: 1024,
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(1024)
  description?: string;

  @ApiProperty({
    description: 'Optional related game project id',
    required: false,
  })
  @IsOptional()
  @IsString()
  gameId?: string;

  @ApiProperty({
    description: 'Optional tags for the thread',
    required: false,
    type: [String],
  })
  @IsOptional()
  tags?: string[];

  @ApiProperty({
    description: 'Optional thread/server photo URL (uploaded photo is preferred on create endpoint)',
    required: false,
  })
  @IsOptional()
  @IsString()
  coverPhoto?: string;
}

