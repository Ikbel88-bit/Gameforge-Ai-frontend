import { IsString, IsOptional, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LinkWalletDto {
  @ApiProperty({ example: '0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb', description: 'Ethereum wallet address' })
  @IsString()
  @Matches(/^0x[a-fA-F0-9]{40}$/, {
    message: 'Invalid Ethereum address format',
  })
  walletAddress: string;

  @ApiProperty({ example: 'ethereum', description: 'Blockchain chain', required: false })
  @IsOptional()
  @IsString()
  chain?: string;
}
