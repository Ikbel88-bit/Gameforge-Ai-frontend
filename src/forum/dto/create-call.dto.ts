import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateCallDto {
  @ApiProperty({ description: 'Callee user id' })
  @IsNotEmpty()
  @IsString()
  calleeId: string;

  @ApiPropertyOptional({ enum: ['voice', 'video'], default: 'voice' })
  @IsOptional()
  @IsString()
  @IsIn(['voice', 'video'])
  callType?: 'voice' | 'video';
}

