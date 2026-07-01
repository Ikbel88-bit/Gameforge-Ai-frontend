import { IsString, IsOptional, IsIn } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class VerifyOwnershipDto {
  @ApiProperty({ example: 'templateId123', description: 'Resource ID to verify' })
  @IsString()
  resourceId: string;

  @ApiProperty({
    enum: ['template_purchase', 'asset_purchase'],
    example: 'template_purchase',
    description: 'Record type',
    required: false,
  })
  @IsOptional()
  @IsIn(['template_purchase', 'asset_purchase'])
  recordType?: 'template_purchase' | 'asset_purchase';
}
