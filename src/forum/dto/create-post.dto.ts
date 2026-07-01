import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CreatePostDto {
  @ApiProperty({ description: 'Post content', maxLength: 5000 })
  @IsString()
  @MaxLength(5000)
  content: string;

  @ApiProperty({ description: 'Reply to a specific post (parent post id)', required: false })
  @IsOptional()
  @IsString()
  parentPostId?: string;

  @ApiProperty({ description: 'Quoted post id (cite this message)', required: false })
  @IsOptional()
  @IsString()
  quotedPostId?: string;

  @ApiProperty({ description: 'Snippet of quoted content (for display)', required: false })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  quotedContent?: string;
}

