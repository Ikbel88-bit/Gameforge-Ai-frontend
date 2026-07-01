import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';

export class UpdatePostDto {
  @ApiProperty({ description: 'New post content', maxLength: 5000 })
  @IsString()
  @MaxLength(5000)
  content: string;
}
