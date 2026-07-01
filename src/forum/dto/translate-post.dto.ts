import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class TranslatePostDto {
  @ApiProperty({
    description: 'Target language code (ISO 639-1, e.g. en, es, fr, de)',
    example: 'en',
    minLength: 2,
    maxLength: 10,
  })
  @IsString()
  @MinLength(2)
  @MaxLength(10)
  targetLanguage: string;
}
