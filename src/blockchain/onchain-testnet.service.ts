import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Contract, JsonRpcProvider, Wallet, ZeroAddress, getAddress } from 'ethers';
import { normalizeEvmPrivateKey } from './normalize-evm-private-key';

const PROOF_ABI = [
  'function mint(address to, string userId, string metadataUri) external returns (uint256)',
  'function nextTokenId() view returns (uint256)',
  'event BadgeMinted(address indexed to, uint256 indexed tokenId, string userId, string metadataUri)',
] as const;

const TEMPLATE_PURCHASE_ABI = [
  'function recordPurchase(address buyerWallet, string userId, string templateId, string paymentIntentId) external',
  'event TemplatePurchased(address indexed buyerWallet, string userId, string templateId, string paymentIntentId, uint256 timestamp)',
] as const;

const DAILY_REWARDS_ABI = [
  'function recordClaim(address userWallet, string userId, string rewardType, uint256 amount) external',
  'event RewardClaimed(address indexed userWallet, string userId, string rewardType, uint256 amount, uint256 timestamp)',
] as const;

const DISCOVERY_ABI = [
  'function recordDiscovery(address explorerWallet, string userId, string projectId) external',
  'event ProjectDiscovered(address indexed explorerWallet, string userId, string projectId, uint256 timestamp)',
] as const;

@Injectable()
export class OnchainTestnetService {
  private readonly logger = new Logger(OnchainTestnetService.name);

  constructor(private readonly configService: ConfigService) {}

  private templatePurchaseMinterPk(): string {
    const dedicated = (
      this.configService.get<string>('templatePurchaseOnchain.minterPrivateKey') || ''
    ).trim();
    if (dedicated) return dedicated;
    return (this.configService.get<string>('testnet.minterPrivateKey') || '').trim();
  }

  isConfigured(): boolean {
    const rpc = this.configService.get<string>('testnet.rpcUrl') || '';
    const pk = this.configService.get<string>('testnet.minterPrivateKey') || '';
    const addr = this.configService.get<string>('testnet.proofContractAddress') || '';
    return !!(rpc.trim() && pk.trim() && addr.trim());
  }

  /** Paid template purchase log on Sepolia (contracts/TemplatePurchaseLog.sol). */
  isTemplatePurchaseOnchainConfigured(): boolean {
    const rpc = (this.configService.get<string>('testnet.rpcUrl') || '').trim();
    const addr = (
      this.configService.get<string>('templatePurchaseOnchain.contractAddress') || ''
    ).trim();
    const pk = this.templatePurchaseMinterPk();
    return !!(rpc && pk && addr);
  }

  isDailyRewardsConfigured(): boolean {
    const rpc = (this.configService.get<string>('testnet.rpcUrl') || '').trim();
    const addr = (this.configService.get<string>('DAILY_REWARDS_CONTRACT_ADDRESS') || '').trim();
    const pk = (this.configService.get<string>('testnet.minterPrivateKey') || '').trim();
    return !!(rpc && pk && addr);
  }

  isDiscoveryConfigured(): boolean {
    const rpc = (this.configService.get<string>('testnet.rpcUrl') || '').trim();
    const addr = (this.configService.get<string>('DISCOVERY_LOG_CONTRACT_ADDRESS') || '').trim();
    const pk = (this.configService.get<string>('testnet.minterPrivateKey') || '').trim();
    return !!(rpc && pk && addr);
  }

  /**
   * True when we can obtain a real Sepolia tx hash for a paid template (dedicated log contract
   * or, if unset, the same ProofOfPlayLog stack as Feuille 1 — mint with a template-purchase URI).
   */
  isTemplatePurchaseSepoliaAvailable(): boolean {
    return this.isTemplatePurchaseOnchainConfigured() || this.isConfigured();
  }

  /**
   * Prefer TemplatePurchaseLog when TEMPLATE_PURCHASE_CONTRACT_ADDRESS is set; otherwise mint on
   * ProofOfPlayLog (identical env to proof-of-play) so Google Sheet / Mongo get txhash + Etherscan.
   */
  async recordTemplatePurchaseSepoliaBestEffort(params: {
    buyerWallet: string | null | undefined;
    userId: string;
    templateId: string;
    paymentIntentId: string;
  }): Promise<{ txHash: string; explorerUrl: string }> {
    if (this.isTemplatePurchaseOnchainConfigured()) {
      return this.recordTemplatePurchaseOnchain(params);
    }
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'On-chain template purchase not available: set SEPOLIA_RPC_URL + PROOF_MINTER_PRIVATE_KEY + PROOF_CONTRACT_ADDRESS, or deploy TemplatePurchaseLog and set TEMPLATE_PURCHASE_CONTRACT_ADDRESS.',
      );
    }

    let toWallet = (params.buyerWallet || '').trim();
    if (toWallet) {
      try {
        toWallet = getAddress(toWallet);
      } catch {
        toWallet = '';
      }
    }
    if (!toWallet) {
      const fromEnv = (
        this.configService.get<string>('proofOfPlay.defaultToWallet') || ''
      ).trim();
      if (fromEnv) {
        try {
          toWallet = getAddress(fromEnv);
        } catch {
          toWallet = '';
        }
      }
    }
    if (!toWallet) {
      const pkRaw = (this.configService.get<string>('testnet.minterPrivateKey') || '').trim();
      const pk = normalizeEvmPrivateKey(pkRaw);
      if (!pk) {
        throw new ServiceUnavailableException(
          'Cannot mint template-purchase receipt: link a wallet, set PROOF_OF_PLAY_DEFAULT_TO_WALLET, or configure PROOF_MINTER_PRIVATE_KEY.',
        );
      }
      toWallet = new Wallet(pk).address;
    }

    const metadataUri = `https://gameforge.app/onchain/template-purchase/v1?templateId=${encodeURIComponent(params.templateId)}&paymentIntent=${encodeURIComponent(params.paymentIntentId)}&userId=${encodeURIComponent(params.userId)}`;
    return this.mintProofBadge({
      toWallet,
      userId: params.userId,
      metadataUri,
    });
  }

  getPublicInfo() {
    const contract = this.configService.get<string>('testnet.proofContractAddress') || '';
    const chainId = this.configService.get<number>('testnet.chainId') ?? 11155111;
    const explorerTxTpl =
      this.configService.get<string>('testnet.explorerTxUrlTemplate') ||
      'https://sepolia.etherscan.io/tx/{{hash}}';
    const proofOfPlaySheet1Url = (
      this.configService.get<string>('proofOfPlay.sheet1Url') || ''
    ).trim();
    const tpAddr = (
      this.configService.get<string>('templatePurchaseOnchain.contractAddress') || ''
    ).trim();
    const dailyAddr = (this.configService.get<string>('DAILY_REWARDS_CONTRACT_ADDRESS') || '').trim();
    const discoveryAddr = (this.configService.get<string>('DISCOVERY_LOG_CONTRACT_ADDRESS') || '').trim();

    const rpc = (this.configService.get<string>('testnet.rpcUrl') || '').trim();
    const tpPk = this.templatePurchaseMinterPk();
    const templatePurchaseOnchainReady = !!(rpc && tpPk && tpAddr);
    const templatePurchaseSepoliaAvailable = this.isTemplatePurchaseSepoliaAvailable();
    let templatePurchaseOnchainBlockedReason: string | null = null;
    if (tpAddr && !templatePurchaseOnchainReady) {
      if (!rpc) templatePurchaseOnchainBlockedReason = 'missing_sepolia_rpc';
      else if (!tpPk) templatePurchaseOnchainBlockedReason = 'missing_minter_private_key';
    }
    return {
      enabled: this.isConfigured(),
      chainId,
      networkHint: chainId === 11155111 ? 'Sepolia' : `chainId ${chainId}`,
      explorerHome:
        chainId === 11155111 ? 'https://sepolia.etherscan.io' : 'configure TESTNET_EXPLORER_TX_URL_TEMPLATE',
      contractAddress: contract.trim() || null,
      explorerTxUrlTemplate: explorerTxTpl,
      /** Same as env PROOF_OF_PLAY_SHEET1_URL — mint / proof-of-play log sheet. */
      proofOfPlaySheet1Url: proofOfPlaySheet1Url || null,
      /** TemplatePurchaseLog.sol — see TEMPLATE_PURCHASE_* env vars */
      templatePurchaseLog: {
        contractAddress: tpAddr || null,
        ready: templatePurchaseOnchainReady,
        /** True if dedicated log contract is ready OR proof mint fallback is available. */
        sepoliaAvailable: templatePurchaseSepoliaAvailable,
        /** When no TEMPLATE_PURCHASE_CONTRACT_ADDRESS but proof Sepolia is configured. */
        usesProofMintFallback: !tpAddr && this.isConfigured(),
        blockedReason: templatePurchaseOnchainBlockedReason,
      },
      dailyRewardsLog: {
        contractAddress: dailyAddr || null,
        ready: this.isDailyRewardsConfigured(),
      },
      discoveryLog: {
        contractAddress: discoveryAddr || null,
        ready: this.isDiscoveryConfigured(),
      },
    };
  }

  /**
   * Mint a lightweight on-chain badge record (event + ids). Requires env + deployed ProofOfPlayLog.
   */
  async mintProofBadge(params: {
    toWallet: string;
    userId: string;
    metadataUri?: string;
  }): Promise<{ txHash: string; tokenId: string; explorerUrl: string }> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'On-chain mint not configured: set SEPOLIA_RPC_URL, PROOF_MINTER_PRIVATE_KEY, PROOF_CONTRACT_ADDRESS',
      );
    }

    const rpc = this.configService.get<string>('testnet.rpcUrl')!.trim();
    const pk = normalizeEvmPrivateKey(
      this.configService.get<string>('testnet.minterPrivateKey')!.trim(),
    );
    const contractAddr = this.configService.get<string>('testnet.proofContractAddress')!.trim();
    const metadataUri =
      params.metadataUri?.trim() ||
      `https://gameforge.app/proof/${encodeURIComponent(params.userId)}/${Date.now()}`;

    const provider = new JsonRpcProvider(rpc);
    const wallet = new Wallet(pk, provider);
    const contract = new Contract(contractAddr, PROOF_ABI, wallet);

    try {
      const tx = await contract.mint(params.toWallet, params.userId, metadataUri);
      const receipt = await tx.wait();
      if (!receipt) {
        throw new Error('No receipt');
      }
      let tokenId = '';
      for (const log of receipt.logs) {
        try {
          const parsed = contract.interface.parseLog(log);
          if (parsed?.name === 'BadgeMinted') {
            tokenId = String(parsed.args.tokenId);
            break;
          }
        } catch {
          // not our event / other contracts
        }
      }
      const tpl =
        this.configService.get<string>('testnet.explorerTxUrlTemplate') ||
        'https://sepolia.etherscan.io/tx/{{hash}}';
      const explorerUrl = tpl.replace('{{hash}}', receipt.hash);
      this.logger.log(`mintProofBadge tx=${receipt.hash} tokenId=${tokenId}`);
      return { txHash: receipt.hash, tokenId: tokenId || 'unknown', explorerUrl };
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.warn(`mintProofBadge failed: ${msg}`);
      throw new BadGatewayException(`On-chain mint failed: ${msg}`);
    }
  }

  async recordTemplatePurchaseOnchain(params: {
    buyerWallet: string | null | undefined;
    userId: string;
    templateId: string;
    paymentIntentId: string;
  }): Promise<{ txHash: string; explorerUrl: string }> {
    if (!this.isTemplatePurchaseOnchainConfigured()) {
      throw new ServiceUnavailableException(
        'Template purchase on-chain not configured: set SEPOLIA_RPC_URL, TEMPLATE_PURCHASE_CONTRACT_ADDRESS, and TEMPLATE_PURCHASE_MINTER_PRIVATE_KEY or PROOF_MINTER_PRIVATE_KEY',
      );
    }

    const rpc = this.configService.get<string>('testnet.rpcUrl')!.trim();
    const pk = normalizeEvmPrivateKey(this.templatePurchaseMinterPk());
    const contractAddr = this.configService
      .get<string>('templatePurchaseOnchain.contractAddress')!
      .trim();

    let buyer = (params.buyerWallet || '').trim();
    if (buyer) {
      try {
        buyer = getAddress(buyer);
      } catch {
        buyer = ZeroAddress;
      }
    } else {
      buyer = ZeroAddress;
    }

    const provider = new JsonRpcProvider(rpc);
    const wallet = new Wallet(pk, provider);
    const contract = new Contract(contractAddr, TEMPLATE_PURCHASE_ABI, wallet);

    try {
      const tx = await contract.recordPurchase(
        buyer,
        params.userId,
        params.templateId,
        params.paymentIntentId,
      );
      const receipt = await tx.wait();
      if (!receipt) {
        throw new Error('No receipt');
      }
      const tpl =
        this.configService.get<string>('testnet.explorerTxUrlTemplate') ||
        'https://sepolia.etherscan.io/tx/{{hash}}';
      const explorerUrl = tpl.replace('{{hash}}', receipt.hash);
      this.logger.log(`recordTemplatePurchaseOnchain tx=${receipt.hash}`);
      return { txHash: receipt.hash, explorerUrl };
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.warn(`recordTemplatePurchaseOnchain failed: ${msg}`);
      throw new BadGatewayException(`Template purchase on-chain failed: ${msg}`);
    }
  }

  async recordDailyRewardClaim(params: {
    userWallet: string;
    userId: string;
    rewardType: string;
    amount: number;
  }): Promise<{ txHash: string; explorerUrl: string }> {
    if (!this.isDailyRewardsConfigured()) {
      throw new ServiceUnavailableException('Daily rewards on-chain not configured');
    }
    const rpc = this.configService.get<string>('testnet.rpcUrl')!.trim();
    const pk = normalizeEvmPrivateKey(this.configService.get<string>('testnet.minterPrivateKey')!.trim());
    const addr = this.configService.get<string>('DAILY_REWARDS_CONTRACT_ADDRESS')!.trim();

    const provider = new JsonRpcProvider(rpc);
    const wallet = new Wallet(pk, provider);
    const contract = new Contract(addr, DAILY_REWARDS_ABI, wallet);

    try {
      const tx = await contract.recordClaim(params.userWallet, params.userId, params.rewardType, BigInt(params.amount));
      const receipt = await tx.wait();
      if (!receipt) throw new Error('No receipt');
      const tpl = this.configService.get<string>('testnet.explorerTxUrlTemplate') || 'https://sepolia.etherscan.io/tx/{{hash}}';
      return { txHash: receipt.hash, explorerUrl: tpl.replace('{{hash}}', receipt.hash) };
    } catch (e: unknown) {
      throw new BadGatewayException(`Daily reward on-chain failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  async recordProjectDiscovery(params: {
    explorerWallet: string;
    userId: string;
    projectId: string;
  }): Promise<{ txHash: string; explorerUrl: string }> {
    if (!this.isDiscoveryConfigured()) {
      throw new ServiceUnavailableException('Discovery on-chain not configured');
    }
    const rpc = this.configService.get<string>('testnet.rpcUrl')!.trim();
    const pk = normalizeEvmPrivateKey(this.configService.get<string>('testnet.minterPrivateKey')!.trim());
    const addr = this.configService.get<string>('DISCOVERY_LOG_CONTRACT_ADDRESS')!.trim();

    const provider = new JsonRpcProvider(rpc);
    const wallet = new Wallet(pk, provider);
    const contract = new Contract(addr, DISCOVERY_ABI, wallet);

    try {
      const tx = await contract.recordDiscovery(params.explorerWallet, params.userId, params.projectId);
      const receipt = await tx.wait();
      if (!receipt) throw new Error('No receipt');
      const tpl = this.configService.get<string>('testnet.explorerTxUrlTemplate') || 'https://sepolia.etherscan.io/tx/{{hash}}';
      return { txHash: receipt.hash, explorerUrl: tpl.replace('{{hash}}', receipt.hash) };
    } catch (e: unknown) {
      throw new BadGatewayException(`Discovery on-chain failed: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}
