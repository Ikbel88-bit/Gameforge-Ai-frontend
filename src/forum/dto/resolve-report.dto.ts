import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';

export class ResolveReportDto {
  @ApiProperty({
    description: 'Action: reviewed (content moderated) or dismissed (report rejected)',
    enum: ['reviewed', 'dismissed'],
  })
  @IsString()
  @IsIn(['reviewed', 'dismissed'])
  action: 'reviewed' | 'dismissed';

  @ApiProperty({
    description: 'Optional note from moderator',
    required: false,
    example: 'Content removed and user warned',
  })
  @IsOptional()
  @IsString()
  modNote?: string;

  @ApiProperty({
    description: 'Ban duration in hours (0 = permanent ban, null/undefined = no ban). Only used if action is "reviewed". The developer can override the AI suggestion.',
    required: false,
    minimum: 0,
    example: 24,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  banDurationHours?: number | null;
}
