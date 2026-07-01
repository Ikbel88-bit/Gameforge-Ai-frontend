import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class MintProofBadgeDto {
  @Matches(/^0x[a-fA-F0-9]{40}$/, { message: 'toWallet must be a checksummed or hex Ethereum address' })
  toWallet: string;

  @IsString()
  @MaxLength(256)
  userId: string;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  metadataUri?: string;
}
