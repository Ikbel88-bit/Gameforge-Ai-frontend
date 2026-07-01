import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsOptional, IsBoolean, IsObject, MinLength, MaxLength } from 'class-validator';

export class CreateForumDto {
  @ApiProperty({
    description: 'The name of the forum',
    example: 'My Gaming Community',
    minLength: 3,
    maxLength: 100
  })
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({
    description: 'Description of the forum',
    example: 'A place for gamers to discuss strategies and share experiences',
    maxLength: 500
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({
    description: 'Whether the forum is public or private',
    example: true,
    default: true
  })
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean = true;

  @ApiPropertyOptional({
    description: 'Additional settings for the forum',
    example: { allowInvites: true, requireApproval: false }
  })
  @IsOptional()
  @IsObject()
  settings?: Record<string, any>;

  @ApiPropertyOptional({
    description: 'Forum icon (URL or data URI)',
    example: 'https://cdn.example.com/forum-icon.png'
  })
  @IsOptional()
  @IsString()
  icon?: string;

  @ApiPropertyOptional({
    description: 'Forum banner (URL or data URI)',
    example: 'https://cdn.example.com/forum-banner.png'
  })
  @IsOptional()
  @IsString()
  banner?: string;
}

export class UpdateForumDto {
  @ApiPropertyOptional({
    description: 'The name of the forum',
    example: 'Updated Gaming Community',
    minLength: 3,
    maxLength: 100
  })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({
    description: 'Description of the forum',
    example: 'An updated place for gamers',
    maxLength: 500
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({
    description: 'Whether the forum is public or private',
    example: false
  })
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @ApiPropertyOptional({
    description: 'Additional settings for the forum',
    example: { allowInvites: false, requireApproval: true }
  })
  @IsOptional()
  @IsObject()
  settings?: Record<string, any>;
}

export class AddForumAdminDto {
  @ApiProperty({
    description: 'User ID to add as admin',
    example: '507f1f77bcf86cd799439011'
  })
  @IsString()
  userId: string;
}

export class InviteForumUserDto {
  @ApiProperty({
    description: 'User ID to invite to the forum',
    example: '507f1f77bcf86cd799439011'
  })
  @IsString()
  userId: string;
}

export class RemoveForumAdminDto {
  @ApiProperty({
    description: 'User ID to remove from admins',
    example: '507f1f77bcf86cd799439011'
  })
  @IsString()
  userId: string;
}