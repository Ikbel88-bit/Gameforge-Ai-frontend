import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ProjectDiscovery, ProjectDiscoveryDocument } from './schemas/project-discovery.schema';
import { OnchainTestnetService } from '../blockchain/onchain-testnet.service';
import { BlockchainService } from '../blockchain/blockchain.service';
import { GoogleSheetsService } from '../integrations/google-sheets.service';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class DiscoveryService {
  private readonly logger = new Logger(DiscoveryService.name);

  constructor(
    @InjectModel(ProjectDiscovery.name)
    private readonly discoveryModel: Model<ProjectDiscoveryDocument>,
    private readonly onchain: OnchainTestnetService,
    private readonly blockchain: BlockchainService,
    private readonly sheets: GoogleSheetsService,
    private readonly configService: ConfigService,
  ) {}

  async recordDiscovery(userId: string, projectId: string) {
    const existing = await this.discoveryModel.findOne({ userId, projectId });
    if (existing) {
      return { success: true, alreadyDiscovered: true, data: existing };
    }

    const discovery = await this.discoveryModel.create({
      userId,
      projectId,
    });

    let onchainSuccess = false;
    let txHash: string | undefined;
    let explorerUrl: string | undefined;

    const wallet = await this.blockchain.getWallet(userId);
    if (wallet?.success && wallet.data?.walletAddress && this.onchain.isDiscoveryConfigured()) {
      try {
        const tx = await this.onchain.recordProjectDiscovery({
          explorerWallet: wallet.data.walletAddress,
          userId,
          projectId,
        });
        onchainSuccess = true;
        txHash = tx.txHash;
        explorerUrl = tx.explorerUrl;
        
        await this.discoveryModel.updateOne(
          { _id: discovery._id },
          { $set: { txHash, explorerUrl } },
        );

        // Google Sheet logging
        await this.logToSheet({
          userid: userId,
          date: new Date().toISOString(),
          txhash: txHash,
          explorerurl: explorerUrl,
          projectId,
        });
      } catch (e) {
        this.logger.error(`Failed to log discovery on-chain/sheet: ${e.message}`);
      }
    }

    return {
      success: true,
      data: {
        discoveryId: discovery._id,
        projectId,
        onchain: onchainSuccess ? { txHash, explorerUrl } : null,
      },
    };
  }

  private async logToSheet(row: Record<string, string | number>) {
    const sheetUrl = (this.configService.get<string>('DISCOVERY_SHEET_URL') || '').trim();
    if (!sheetUrl) return;
    // Hardcoded default sheet name as requested (consistent with others like templatePurchase)
    const sheetName = 'Feuille 1';
    try {
      await this.sheets.appendByHeader(sheetUrl, sheetName, row);
    } catch (e) {
      this.logger.warn(`Discovery sheet append failed: ${e.message}`);
    }
  }

  async getMyDiscoveries(userId: string) {
    const discoveries = await this.discoveryModel.find({ userId }).sort({ createdAt: -1 }).limit(100).lean();
    return { success: true, data: discoveries };
  }
}
