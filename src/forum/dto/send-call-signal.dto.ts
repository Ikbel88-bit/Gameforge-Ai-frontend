import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsObject, IsOptional, IsString } from 'class-validator';

export class SendCallSignalDto {
  @ApiProperty({ enum: ['offer', 'answer', 'ice', 'hangup', 'accept', 'reject'] })
  @IsNotEmpty()
  @IsString()
  @IsIn(['offer', 'answer', 'ice', 'hangup', 'accept', 'reject'])
  type: 'offer' | 'answer' | 'ice' | 'hangup' | 'accept' | 'reject';

  @ApiPropertyOptional({ description: 'WebRTC payload (SDP / ICE candidate / extra)' })
  @IsOptional()
  @IsObject()
  payload?: Record<string, any>;
}

