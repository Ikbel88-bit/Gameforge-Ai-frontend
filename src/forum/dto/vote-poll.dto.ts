import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class VotePollDto {
  @ApiProperty({
    description: 'Index du choix (0-based). Ex: 0 = premier choix, 1 = deuxième, etc.',
    example: 0,
    minimum: 0,
  })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  choiceIndex: number;
}
