import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TriggerN8nWebhookDto } from './dto/trigger-n8n-webhook.dto';
import { GoogleSheetsService } from '../integrations/google-sheets.service';
import { OnchainTestnetService } from '../blockchain/onchain-testnet.service';
import { OnchainBadgesService } from '../blockchain/onchain-badges.service';
import { BlockchainService } from '../blockchain/blockchain.service';
import { NotificationsService } from '../notifications/notifications.service';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ProofOfPlayRun, ProofOfPlayRunDocument } from './schemas/proof-of-play-run.schema';
import { UserBadgeUnlock, UserBadgeUnlockDocument } from './schemas/user-badge-unlock.schema';
import { BadgeGift, BadgeGiftDocument } from './schemas/badge-gift.schema';
import { UsersService } from '../users/users.service';
import {
  PROGRESS_BADGE_TIERS,
  resolveProgressTier,
  resolveTitleFromBadgeKey,
} from './badge-progress.util';

@Injectable()
export class ProofOfPlayService {
  private readonly logger = new Logger(ProofOfPlayService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly sheets: GoogleSheetsService,
    private readonly onchain: OnchainTestnetService,
    private readonly onchainBadges: OnchainBadgesService,
    private readonly blockchainService: BlockchainService,
    private readonly notificationsService: NotificationsService,
    private readonly usersService: UsersService,
    @InjectModel(ProofOfPlayRun.name)
    private readonly runModel: Model<ProofOfPlayRunDocument>,
    @InjectModel(UserBadgeUnlock.name)
    private readonly badgeUnlockModel: Model<UserBadgeUnlockDocument>,
    @InjectModel(BadgeGift.name)
    private readonly badgeGiftModel: Model<BadgeGiftDocument>,
  ) {}

  async forwardToN8nWebhook(
    userId: string,
    dto: TriggerN8nWebhookDto,
    rawBody: Record<string, unknown>,
  ) {
    const idSnake =
      dto.discount_id != null && String(dto.discount_id).trim() !== ''
        ? String(dto.discount_id).trim()
        : null;
    const idCamel =
      dto.discountId != null && String(dto.discountId).trim() !== ''
        ? String(dto.discountId).trim()
        : null;
    const discountIdFinal = idSnake ?? idCamel;

    const countRaw = dto.discountCount ?? dto.discount_count;
    const discountCount =
      countRaw != null && !Number.isNaN(Number(countRaw)) ? Number(countRaw) : 0;
    const discountIdOrCount =
      discountIdFinal ?? (discountCount > 0 ? String(discountCount) : '');

    const totalPlaytimeSeconds = dto.totalPlaytimeSeconds ?? 0;
    const score = dto.score ?? 0;
    const gameProgress = this.pickGameProgress(dto, rawBody);
    const forumEngagementScore = dto.forumEngagementScore ?? 0;
    const minPlaytime = this.configService.get<number>('proofOfPlay.minPlaytimeSeconds') ?? 3600;
    const minForum = this.configService.get<number>('proofOfPlay.minForumEngagementScore') ?? 25;

    const canonicalBody: Record<string, unknown> = {
      userId,
      score,
      totalPlaytimeSeconds,
      forumEngagementScore,
      ...(gameProgress != null && Number.isFinite(gameProgress)
        ? { gameProgress }
        : {}),
      ...(dto.projectId ? { projectId: dto.projectId } : {}),
      ...(dto.gameName ? { gameName: dto.gameName } : {}),
      data: {
        play: {
          totalPlaytimeSeconds,
          score,
          ...(gameProgress != null && Number.isFinite(gameProgress)
            ? { gameProgress }
            : {}),
          ...(dto.projectId ? { projectId: dto.projectId } : {}),
          ...(dto.gameName ? { gameName: dto.gameName } : {}),
        },
        forum: {
          engagementScore: forumEngagementScore,
        },
      },
      source: 'backend_direct_automation',
      triggeredAt: new Date().toISOString(),
    };

    if (discountIdFinal) {
      canonicalBody.discountId = discountIdFinal;
      canonicalBody.discount_id = discountIdFinal;
    }
    if (discountCount > 0) {
      canonicalBody.discountCount = discountCount;
      canonicalBody.discount_count = discountCount;
    }

    const body = { ...rawBody, ...canonicalBody };

    const eligible = totalPlaytimeSeconds > minPlaytime && forumEngagementScore > minForum;
    if (!eligible) {
      return {
        success: true,
        eligible: false,
        reason: `Criteria not met: totalPlaytimeSeconds>${minPlaytime} and forumEngagementScore>${minForum}`,
        forwarded: body,
      };
    }

    const sheet2Url = (this.configService.get<string>('proofOfPlay.sheet2Url') || '').trim();
    if (sheet2Url) {
      await this.sheets.appendByHeader(sheet2Url, 'Feuille 2', {
        user_id: userId,
        discount_id: discountIdOrCount,
        discount_count: discountIdOrCount,
      });
    }

    const walletFromBody = this.pickString(rawBody.toWallet);
    const walletFromEnv = this.pickString(
      this.configService.get<string>('proofOfPlay.defaultToWallet') ||
        this.configService.get<string>('PROOF_OF_PLAY_DEFAULT_TO_WALLET'),
    );
    const toWallet = walletFromBody || walletFromEnv;

    const metadataUri = this.pickString(rawBody.metadataUri);
    const result: {
      success: boolean;
      eligible: boolean;
      forwarded: Record<string, unknown>;
      mint: Record<string, unknown>;
      badges: Array<Record<string, unknown>>;
      historyId?: string;
    } = {
      success: true,
      eligible: true,
      forwarded: body,
      mint: {},
      badges: [],
    };

    let mintOk = false;
    let txHash = '';
    let tokenId = '';
    let explorerUrl = '';
    let mintError = '';
    try {
      if (!toWallet) {
        throw new Error('Missing toWallet. Provide `toWallet` in request or set PROOF_OF_PLAY_DEFAULT_TO_WALLET.');
      }
      const minted = await this.onchain.mintProofBadge({
        toWallet,
        userId,
        metadataUri: metadataUri || undefined,
      });
      mintOk = true;
      txHash = minted.txHash;
      tokenId = minted.tokenId;
      explorerUrl = minted.explorerUrl;
      result.mint = minted;
    } catch (e: unknown) {
      mintError = e instanceof Error ? e.message : String(e);
      result.mint = { success: false, message: mintError };
    }

    if (mintOk) {
      await this.notificationsService.createProofOfPlayRewardNotification({
        userId,
        body: body as Record<string, unknown>,
        snapshot: {
          txHash,
          tokenId,
          explorerUrl,
          score,
          totalPlaytimeSeconds,
          forumEngagementScore,
        },
      });
    }

    const sheet1Url = (this.configService.get<string>('proofOfPlay.sheet1Url') || '').trim();
    if (sheet1Url) {
      await this.sheets.appendByHeader(sheet1Url, 'Feuille 1', {
        userid: userId,
        date: new Date().toISOString(),
        txhash: mintOk ? txHash : '',
        linktransaction: mintOk ? explorerUrl : '',
      });
    }

    const run = await this.runModel.create({
      userId,
      eligible: true,
      score,
      totalPlaytimeSeconds,
      forumEngagementScore,
      proofMintSuccess: mintOk,
      proofTxHash: mintOk ? txHash : undefined,
      proofTokenId: mintOk ? tokenId : undefined,
      proofExplorerUrl: mintOk ? explorerUrl : undefined,
      proofMintError: mintOk ? undefined : mintError,
      payload: body,
    });
    result.historyId = String(run._id);

    const proofMint =
      mintOk && txHash && explorerUrl
        ? { txHash, explorerUrl }
        : undefined;
    const badgeMinted = await this.tryMintBadges({
      userId,
      gameProgress,
      walletFromBody: this.pickString(rawBody.toWallet),
      proofMint,
    });
    result.badges = badgeMinted;

    return result;
  }

  async getUserHistory(userId: string) {
    const [runs, badges] = await Promise.all([
      this.runModel.find({ userId }).sort({ createdAt: -1 }).limit(200).lean(),
      this.badgeUnlockModel.find({ userId }).sort({ createdAt: -1 }).lean(),
    ]);
    return {
      success: true,
      data: {
        userId,
        runs,
        badges: badges.map((b) => {
          try {
            return this.enrichBadgeUnlock(b);
          } catch {
            const badgeKey = String((b as any)?.badgeKey || '');
            return {
              ...(b as any),
              title:
                (typeof (b as any)?.title === 'string' && String((b as any).title).trim()) ||
                badgeKey,
              status: (b as any)?.status === 'gifted' ? 'gifted' : 'earned',
              gameProgressPercent:
                typeof (b as any)?.gameProgressPercent === 'number' &&
                Number.isFinite((b as any).gameProgressPercent)
                  ? (b as any).gameProgressPercent
                  : null,
              progressRangeLabel: null,
            };
          }
        }),
      },
    };
  }

  async getHistoryGlobal(limit = 200) {
    const l = Math.min(500, Math.max(1, Math.floor(limit)));
    const runs = await this.runModel.find().sort({ createdAt: -1 }).limit(l).lean();
    return { success: true, data: { count: runs.length, runs } };
  }

  async searchUsersForGift(q: string, requesterUserId: string, limit = 20) {
    const res = await this.usersService.searchForGift(q, limit);
    const items = (res.data.items || []).filter((u: any) => String(u.id) !== String(requesterUserId));
    return { success: true, data: { items } };
  }

  async listMyBadges(userId: string) {
    const items = await this.badgeUnlockModel.find({ userId }).sort({ createdAt: -1 }).lean();
    const visible = items.filter((x: any) => Number(x?.amount || 0) > 0);
    return {
      success: true,
      data: {
        userId,
        badges: visible.map((b) => {
          try {
            return this.enrichBadgeUnlock(b);
          } catch {
            const badgeKey = String((b as any)?.badgeKey || '');
            return {
              ...(b as any),
              title:
                (typeof (b as any)?.title === 'string' && String((b as any).title).trim()) ||
                badgeKey,
              status: (b as any)?.status === 'gifted' ? 'gifted' : 'earned',
              gameProgressPercent:
                typeof (b as any)?.gameProgressPercent === 'number' &&
                Number.isFinite((b as any).gameProgressPercent)
                  ? (b as any).gameProgressPercent
                  : null,
              progressRangeLabel: null,
            };
          }
        }),
      },
    };
  }

  async listMyGifts(userId: string) {
    const [sent, received] = await Promise.all([
      this.badgeGiftModel.find({ fromUserId: userId }).sort({ createdAt: -1 }).limit(200).lean(),
      this.badgeGiftModel.find({ toUserId: userId }).sort({ createdAt: -1 }).limit(200).lean(),
    ]);
    return {
      success: true,
      data: {
        userId,
        sent: sent.map((g) => this.enrichGiftDoc(g)),
        received: received.map((g) => this.enrichGiftDoc(g)),
      },
    };
  }

  async giftBadge(params: {
    fromUserId: string;
    toUserId: string;
    badgeKey: string;
  }) {
    const amount = 1;
    const badgeKey = String(params.badgeKey || '').trim();
    if (!badgeKey) throw new BadRequestException('badgeKey is required');
    if (String(params.fromUserId) === String(params.toUserId)) {
      throw new BadRequestException('Cannot gift badge to yourself');
    }

    const sender = await this.badgeUnlockModel.findOne({
      userId: params.fromUserId,
      badgeKey,
    });
    if (!sender || (sender.amount ?? 0) < amount) {
      throw new BadRequestException('Not enough badge amount to gift');
    }
    const tokenId = Number(sender.tokenId);
    if (!Number.isFinite(tokenId)) {
      throw new BadRequestException('Invalid badge token id');
    }

    const giftTitle =
      (sender.title && String(sender.title).trim()) ||
      resolveTitleFromBadgeKey(badgeKey) ||
      badgeKey;

    const senderProgress =
      typeof sender.gameProgressPercent === 'number' && Number.isFinite(sender.gameProgressPercent)
        ? Math.min(100, Math.max(0, sender.gameProgressPercent))
        : undefined;

    sender.amount = Math.max(0, Number(sender.amount || 0) - amount);
    await sender.save();

    const receiver = await this.badgeUnlockModel.findOne({
      userId: params.toUserId,
      badgeKey,
    });
    if (receiver) {
      receiver.amount = Number(receiver.amount || 0) + amount;
      receiver.tokenId = tokenId;
      receiver.title = giftTitle;
      receiver.status = 'gifted';
      if (senderProgress != null) {
        receiver.gameProgressPercent = senderProgress;
      }
      await receiver.save();
    } else {
      await this.badgeUnlockModel.create({
        userId: params.toUserId,
        badgeKey,
        tokenId,
        amount,
        title: giftTitle,
        status: 'gifted',
        ...(senderProgress != null ? { gameProgressPercent: senderProgress } : {}),
        note: `Gifted from ${params.fromUserId}`,
      });
    }

    let onchainTransferSuccess = false;
    let txHash: string | undefined;
    let explorerUrl: string | undefined;
    let onchainError: string | undefined;

    const fromWallet = await this.getUserWalletAddress(params.fromUserId);
    const toWallet = await this.getUserWalletAddress(params.toUserId);
    if (fromWallet && toWallet && this.onchainBadges.isConfigured()) {
      try {
        const tx = await this.onchainBadges.adminTransferBadge(
          fromWallet,
          toWallet,
          tokenId,
          amount,
        );
        onchainTransferSuccess = true;
        txHash = tx.txHash;
        explorerUrl = tx.explorerUrl;
      } catch (e: unknown) {
        onchainError = e instanceof Error ? e.message : String(e);
      }
    } else {
      onchainError = 'Wallet missing for sender/receiver or badges contract not configured';
    }

    const gift = await this.badgeGiftModel.create({
      fromUserId: params.fromUserId,
      toUserId: params.toUserId,
      badgeKey,
      title: giftTitle,
      tokenId,
      amount,
      onchainTransferSuccess,
      txHash,
      explorerUrl,
      onchainError,
    });

    try {
      const su = await this.usersService.findById(params.fromUserId);
      const senderLabel =
        (su?.username && String(su.username).trim()) ||
        (su?.fullName && String(su.fullName).trim()) ||
        (su?.email && String(su.email).trim()) ||
        'Another player';
      await this.notificationsService.createBadgeGiftReceivedNotification({
        userId: params.toUserId,
        senderUsername: senderLabel,
        badgeTitle: giftTitle,
        badgeKey,
        giftId: String(gift._id),
        explorerUrl: explorerUrl ?? null,
      });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.warn(`Badge gift notification skipped: ${msg}`);
    }

    return {
      success: true,
      data: {
        giftId: String(gift._id),
        fromUserId: params.fromUserId,
        toUserId: params.toUserId,
        badgeKey,
        title: giftTitle,
        status: 'gifted',
        tokenId,
        amount,
        onchainTransferSuccess,
        txHash: txHash || null,
        explorerUrl: explorerUrl || null,
        onchainError: onchainError || null,
      },
    };
  }

  private pickString(v: unknown): string | undefined {
    if (typeof v !== 'string') return undefined;
    const t = v.trim();
    return t ? t : undefined;
  }

  private pickGameProgress(
    dto: TriggerN8nWebhookDto,
    raw: Record<string, unknown>,
  ): number | undefined {
    const fromDto = dto.gameProgress;
    if (fromDto != null && Number.isFinite(Number(fromDto))) {
      return Number(fromDto);
    }
    const snake = raw['game_progress'];
    if (snake != null && Number.isFinite(Number(snake))) {
      return Number(snake);
    }
    return undefined;
  }

  private enrichBadgeUnlock<
    T extends {
      badgeKey?: string;
      title?: string;
      status?: string;
      gameProgressPercent?: number;
    },
  >(
    doc: T,
  ): T & {
    title: string;
    status: 'earned' | 'gifted';
    gameProgressPercent: number | null;
    progressRangeLabel: string | null;
  } {
    const badgeKey = String(doc.badgeKey);
    let resolvedTitle: string | undefined;
    try {
      resolvedTitle =
        typeof resolveTitleFromBadgeKey === 'function'
          ? resolveTitleFromBadgeKey(badgeKey)
          : undefined;
    } catch {
      resolvedTitle = undefined;
    }
    const title =
      (typeof doc.title === 'string' && doc.title.trim()) ||
      resolvedTitle ||
      badgeKey;
    const status: 'earned' | 'gifted' =
      doc.status === 'gifted' ? 'gifted' : 'earned';
    const raw = doc.gameProgressPercent;
    const gameProgressPercent =
      typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
    let progressRangeLabel: string | null = null;
    if (gameProgressPercent == null) {
      try {
        progressRangeLabel = this.progressRangeFromBadgeKey(badgeKey);
      } catch {
        progressRangeLabel = null;
      }
    }
    return { ...doc, title, status, gameProgressPercent, progressRangeLabel };
  }

  private progressRangeFromBadgeKey(badgeKey: string): string | null {
    const key = String(badgeKey || '').trim();
    const tier = PROGRESS_BADGE_TIERS.find((t) => t.badgeKey === key);
    if (tier) return `${tier.min}%-${tier.max}%`;

    const k = key.toLowerCase();
    if (k.includes('progress_hardcore')) return '85%-89%';
    if (k.includes('progress_score_starter')) return '90%-92%';
    if (k.includes('progress_high_scorer')) return '93%-95%';
    if (k.includes('progress_legend') || k.includes('legend')) return '96%-100%';
    return null;
  }

  private enrichGiftDoc<T extends { badgeKey?: string; title?: string }>(
    doc: T,
  ): T & { title: string } {
    const badgeKey = String(doc.badgeKey);
    const title =
      (typeof doc.title === 'string' && doc.title.trim()) ||
      resolveTitleFromBadgeKey(badgeKey) ||
      badgeKey;
    return { ...doc, title };
  }

  private async tryMintBadges(params: {
    userId: string;
    gameProgress?: number;
    walletFromBody?: string;
    /** Proof-of-play contract mint (Sepolia); same row as Sheet `linktransaction`. */
    proofMint?: { txHash: string; explorerUrl: string };
  }): Promise<Array<Record<string, unknown>>> {
    const out: Array<Record<string, unknown>> = [];
    if (params.gameProgress == null || !Number.isFinite(params.gameProgress)) {
      return out;
    }
    const tier = resolveProgressTier(params.gameProgress);
    if (!tier) return out;

    const progressBase =
      this.configService.get<number>('badges.progressTokenBase') ?? 3000;
    const tokenId = progressBase + tier.tokenIndex + 1;

    const walletFromEnv = this.pickString(
      this.configService.get<string>('proofOfPlay.defaultToWallet') ||
        this.configService.get<string>('PROOF_OF_PLAY_DEFAULT_TO_WALLET'),
    );
    const wallet = params.walletFromBody || walletFromEnv;

    const minted = await this.ensureBadgeMinted(
      params.userId,
      tier.badgeKey,
      tokenId,
      tier.title,
      wallet,
      params.gameProgress,
      params.proofMint,
    );
    out.push({
      badgeKey: tier.badgeKey,
      title: tier.title,
      status: 'earned' as const,
      tokenId,
      gameProgress: params.gameProgress,
      progressRange: `${tier.min}-${tier.max}`,
      ...minted,
    });
    return out;
  }

  private async ensureBadgeMinted(
    userId: string,
    badgeKey: string,
    tokenId: number,
    title: string,
    wallet?: string,
    gameProgressPercent?: number,
    proofMint?: { txHash: string; explorerUrl: string },
  ): Promise<Record<string, unknown>> {
    const progressStored =
      gameProgressPercent != null && Number.isFinite(gameProgressPercent)
        ? Math.min(100, Math.max(0, gameProgressPercent))
        : undefined;

    const proofPlayFields = (() => {
      const h = proofMint?.txHash?.trim();
      const u = proofMint?.explorerUrl?.trim();
      if (!h && !u) return {};
      return {
        ...(h ? { proofPlayTxHash: h } : {}),
        ...(u ? { proofPlayExplorerUrl: u } : {}),
      };
    })();

    const existing = await this.badgeUnlockModel.findOne({ userId, badgeKey }).lean();
    if (existing) {
      if (
        Object.keys(proofPlayFields).length &&
        !(existing as any).proofPlayExplorerUrl?.trim()
      ) {
        await this.badgeUnlockModel.updateOne(
          { userId, badgeKey },
          { $set: proofPlayFields },
        );
      }
      const refreshed = await this.badgeUnlockModel.findOne({ userId, badgeKey }).lean();
      const doc = refreshed || existing;
      const displayTitle =
        doc.title?.trim() ||
        resolveTitleFromBadgeKey(badgeKey) ||
        title;
      const status: 'earned' | 'gifted' =
        doc.status === 'gifted' ? 'gifted' : 'earned';
      return {
        minted: false,
        alreadyUnlocked: true,
        title: displayTitle,
        status,
        txHash: doc.txHash || null,
        explorerUrl: doc.explorerUrl || null,
        proofPlayTxHash: (doc as any).proofPlayTxHash || null,
        proofPlayExplorerUrl: (doc as any).proofPlayExplorerUrl || null,
      };
    }

    if (!wallet) {
      await this.badgeUnlockModel.create({
        userId,
        badgeKey,
        tokenId,
        title,
        status: 'earned',
        amount: 1,
        ...(progressStored != null ? { gameProgressPercent: progressStored } : {}),
        ...proofPlayFields,
        note: 'Wallet missing; badge marked unlocked off-chain only.',
      });
      return {
        minted: false,
        alreadyUnlocked: false,
        title,
        status: 'earned' as const,
        warning: 'Wallet missing, saved off-chain only',
        ...proofPlayFields,
      };
    }

    if (!this.onchainBadges.isConfigured()) {
      await this.badgeUnlockModel.create({
        userId,
        badgeKey,
        tokenId,
        title,
        status: 'earned',
        amount: 1,
        ...(progressStored != null ? { gameProgressPercent: progressStored } : {}),
        ...proofPlayFields,
        note: 'Badges contract not configured; unlocked off-chain only.',
      });
      return {
        minted: false,
        alreadyUnlocked: false,
        title,
        status: 'earned' as const,
        warning: 'Badges contract not configured, saved off-chain only',
        ...proofPlayFields,
      };
    }

    try {
      const minted = await this.onchainBadges.mintBadge(wallet, tokenId, 1);
      await this.badgeUnlockModel.create({
        userId,
        badgeKey,
        tokenId,
        title,
        status: 'earned',
        amount: 1,
        ...(progressStored != null ? { gameProgressPercent: progressStored } : {}),
        txHash: minted.txHash,
        explorerUrl: minted.explorerUrl,
        ...proofPlayFields,
      });
      return {
        minted: true,
        alreadyUnlocked: false,
        title,
        status: 'earned' as const,
        ...minted,
        ...proofPlayFields,
      };
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      this.logger.warn(`Badge mint failed for ${badgeKey}: ${msg}`);
      return {
        minted: false,
        alreadyUnlocked: false,
        title,
        status: 'earned' as const,
        error: msg,
      };
    }
  }

  private async getUserWalletAddress(userId: string): Promise<string | undefined> {
    const w = await this.blockchainService.getWallet(userId);
    const a = w?.success ? w.data?.walletAddress : null;
    return a ? String(a) : undefined;
  }
}
