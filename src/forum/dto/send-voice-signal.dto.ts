import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsObject, IsOptional, IsString } from 'class-validator';

export class SendVoiceSignalDto {
  @ApiProperty({
    enum: ['offer', 'answer', 'ice', 'screen_share_start', 'screen_share_stop'],
    description: 'WebRTC SDP/ICE or screen-share broadcast markers',
  })
  @IsNotEmpty()
  @IsString()
  @IsIn(['offer', 'answer', 'ice', 'screen_share_start', 'screen_share_stop'])
  type: 'offer' | 'answer' | 'ice' | 'screen_share_start' | 'screen_share_stop';

  @ApiPropertyOptional({
    description:
      'Peer user id for offer/answer/ice. Omit or use __broadcast__ for screen_share_start/stop (default __broadcast__).',
  })
  @IsOptional()
  @IsString()
  toUserId?: string;

  @ApiPropertyOptional({ description: 'SDP, ICE candidate map, or extra metadata' })
  @IsOptional()
  @IsObject()
  payload?: Record<string, any>;
}
