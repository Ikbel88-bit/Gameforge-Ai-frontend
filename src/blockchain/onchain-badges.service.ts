import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Contract, JsonRpcProvider, Wallet } from 'ethers';
import { normalizeEvmPrivateKey } from './normalize-evm-private-key';

const BADGE_ABI = [
  'function mint(address to, uint256 id, uint256 amount, bytes data) external',
  'function mintBatch(address to, uint256[] ids, uint256[] amounts, bytes data) external',
  'function adminTransfer(address from, address to, uint256 id, uint256 amount) external',
] as const;

@Injectable()
export class OnchainBadgesService {
  private readonly logger = new Logger(OnchainBadgesService.name);

  constructor(private readonly configService: ConfigService) {}

  isConfigured(): boolean {
    const rpc = this.configService.get<string>('badges.rpcUrl') || '';
    const pk = this.configService.get<string>('badges.minterPrivateKey') || '';
    const addr = this.configService.get<string>('badges.contractAddress') || '';
    return !!(rpc.trim() && pk.trim() && addr.trim());
  }

  async mintBadge(toWallet: string, tokenId: number, amount = 1) {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'Badges mint not configured: set BADGES_RPC_URL, BADGES_MINTER_PRIVATE_KEY, BADGES1155_CONTRACT_ADDRESS',
      );
    }

    const rpc = this.configService.get<string>('badges.rpcUrl')!.trim();
    const pk = normalizeEvmPrivateKey(
      this.configService.get<string>('badges.minterPrivateKey')!.trim(),
    );
    const contractAddr = this.configService.get<string>('badges.contractAddress')!.trim();

    const provider = new JsonRpcProvider(rpc);
    const wallet = new Wallet(pk, provider);
    const contract = new Contract(contractAddr, BADGE_ABI, wallet);

    try {
      const tx = await contract.mint(toWallet, BigInt(tokenId), BigInt(amount), '0x');
      const receipt = await tx.wait();
      if (!receipt) throw new Error('No receipt');
      const hash = receipt.hash;
      const tpl =
        this.configService.get<string>('badges.explorerTxUrlTemplate') ||
        'https://polygonscan.com/tx/{{hash}}';
      const explorerUrl = tpl.replace('{{hash}}', hash);
      return { txHash: hash, explorerUrl };
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.warn(`mintBadge failed: ${msg}`);
      throw new BadGatewayException(`Badges mint failed: ${msg}`);
    }
  }

  async adminTransferBadge(fromWallet: string, toWallet: string, tokenId: number, amount = 1) {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'Badges transfer not configured: set BADGES_RPC_URL, BADGES_MINTER_PRIVATE_KEY, BADGES1155_CONTRACT_ADDRESS',
      );
    }

    const rpc = this.configService.get<string>('badges.rpcUrl')!.trim();
    const pk = normalizeEvmPrivateKey(
      this.configService.get<string>('badges.minterPrivateKey')!.trim(),
    );
    const contractAddr = this.configService.get<string>('badges.contractAddress')!.trim();

    const provider = new JsonRpcProvider(rpc);
    const wallet = new Wallet(pk, provider);
    const contract = new Contract(contractAddr, BADGE_ABI, wallet);

    try {
      const tx = await contract.adminTransfer(
        fromWallet,
        toWallet,
        BigInt(tokenId),
        BigInt(amount),
      );
      const receipt = await tx.wait();
      if (!receipt) throw new Error('No receipt');
      const hash = receipt.hash;
      const tpl =
        this.configService.get<string>('badges.explorerTxUrlTemplate') ||
        'https://polygonscan.com/tx/{{hash}}';
      const explorerUrl = tpl.replace('{{hash}}', hash);
      return { txHash: hash, explorerUrl };
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.warn(`adminTransferBadge failed: ${msg}`);
      throw new BadGatewayException(`Badges transfer failed: ${msg}`);
    }
  }
}
