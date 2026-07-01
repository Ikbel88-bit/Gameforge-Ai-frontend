import { ApiProperty } from '@nestjs/swagger';
import { ArrayMinSize, ArrayMaxSize, IsArray, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreatePollDto {
  @ApiProperty({
    description: 'Question du sondage (ex: Avez-vous acheté le jeu ?)',
    example: 'Avez-vous acheté le jeu ?',
    maxLength: 300,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(300)
  question: string;

  @ApiProperty({
    description: 'Liste des choix (2 à 10 options)',
    example: ['Oui', 'Non', 'Pas encore'],
    type: [String],
    minItems: 2,
    maxItems: 10,
  })
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  choices: string[];

  @ApiProperty({ description: 'ID du post auquel attacher le sondage (optionnel)', required: false })
  @IsOptional()
  @IsString()
  postId?: string;
}
