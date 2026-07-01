import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class GenerateUnityTemplateDto {
  @ApiProperty({
    example: 'Create a simple 2D top-down shooter with enemies spawning and score tracking.',
    description: 'High-level prompt used to generate a Unity 2D template',
  })
  @IsString()
  @MaxLength(2000)
  prompt: string;

  @ApiProperty({
    required: false,
    example: 'Neon style, medium difficulty, focus on mobile controls.',
    description: 'Optional guidance for generation',
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  @ApiProperty({
    required: false,
    example: 'Action Arena Starter',
    description: 'Optional explicit template name override',
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;
}
