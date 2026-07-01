import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { DailyRewardClaim, DailyRewardClaimDocument } from './schemas/daily-reward-claim.schema';
import { OnchainTestnetService } from '../blockchain/onchain-testnet.service';
import { BlockchainService } from '../blockchain/blockchain.service';
import { GoogleSheetsService } from '../integrations/google-sheets.service';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class DailyRewardsService {
  private readonly logger = new Logger(DailyRewardsService.name);

  constructor(
    @InjectModel(DailyRewardClaim.name)
    private readonly claimModel: Model<DailyRewardClaimDocument>,
    private readonly onchain: OnchainTestnetService,
    private readonly blockchain: BlockchainService,
    private readonly sheets: GoogleSheetsService,
    private readonly configService: ConfigService,
  ) {}

  async claimReward(userId: string, rewardType: string, amount: number) {
    const claim = await this.claimModel.create({
      userId,
      rewardType,
      amount,
    });

    let onchainSuccess = false;
    let txHash: string | undefined;
    let explorerUrl: string | undefined;

    const wallet = await this.blockchain.getWallet(userId);
    if (wallet?.success && wallet.data?.walletAddress && this.onchain.isDailyRewardsConfigured()) {
      try {
        const tx = await this.onchain.recordDailyRewardClaim({
          userWallet: wallet.data.walletAddress,
          userId,
          rewardType,
          amount,
        });
        onchainSuccess = true;
        txHash = tx.txHash;
        explorerUrl = tx.explorerUrl;
        
        await this.claimModel.updateOne(
          { _id: claim._id },
          { $set: { txHash, explorerUrl } },
        );

        // Google Sheet logging
        await this.logToSheet({
          userid: userId,
          date: new Date().toISOString(),
          txhash: txHash,
          explorerurl: explorerUrl,
          rewardType,
          amount,
        });
      } catch (e) {
        this.logger.error(`Failed to log daily reward on-chain/sheet: ${e.message}`);
      }
    }

    return {
      success: true,
      data: {
        claimId: claim._id,
        rewardType,
        amount,
        onchain: onchainSuccess ? { txHash, explorerUrl } : null,
      },
    };
  }

  private async logToSheet(row: Record<string, string | number>) {
    const sheetUrl = (this.configService.get<string>('DAILY_REWARDS_SHEET_URL') || '').trim();
    if (!sheetUrl) return;
    // Hardcoded default sheet name as requested (consistent with others like templatePurchase)
    const sheetName = 'Feuille 1';
    try {
      await this.sheets.appendByHeader(sheetUrl, sheetName, row);
    } catch (e) {
      this.logger.warn(`Daily rewards sheet append failed: ${e.message}`);
    }
  }

  async getMyClaims(userId: string) {
    const claims = await this.claimModel.find({ userId }).sort({ createdAt: -1 }).limit(50).lean();
    return { success: true, data: claims };
  }
}
