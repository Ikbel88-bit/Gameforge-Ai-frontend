import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateDmMessageDto {
  @ApiPropertyOptional({ description: 'Text content (optional if media is provided)' })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  content?: string;

  @ApiPropertyOptional({ enum: ['text', 'image', 'video', 'audio', 'file'], default: 'text' })
  @IsOptional()
  @IsString()
  @IsIn(['text', 'image', 'video', 'audio', 'file'])
  type?: 'text' | 'image' | 'video' | 'audio' | 'file';

  @ApiPropertyOptional({ description: 'Reply-to message id (optional)' })
  @IsOptional()
  @IsString()
  replyToMessageId?: string;

  @ApiPropertyOptional({ description: 'Client-generated temp id (optional, for optimistic UI)' })
  @IsOptional()
  @IsString()
  clientMessageId?: string;

  @ApiPropertyOptional({ description: 'Optional metadata' })
  @IsOptional()
  metadata?: Record<string, any>;

  @ApiProperty({ description: 'conversationId is provided via URL' })
  @IsNotEmpty()
  @IsString()
  conversationId: string;
}

