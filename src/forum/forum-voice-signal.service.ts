import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ForumChatService } from './forum-chat.service';
import {
  ForumVoiceSignal,
  ForumVoiceSignalDocument,
  ForumVoiceSignalType,
} from './schemas/forum-voice-signal.schema';

export const FORUM_VOICE_BROADCAST = '__broadcast__';

@Injectable()
export class ForumVoiceSignalService {
  constructor(
    @InjectModel(ForumVoiceSignal.name)
    private readonly signalModel: Model<ForumVoiceSignalDocument>,
    private readonly forumChatService: ForumChatService,
  ) {}

  private async requireParticipant(forumId: string, channelId: string, userId: string): Promise<string[]> {
    const participants = await this.forumChatService.getVoiceChannelParticipants(forumId, channelId);
    if (!participants.includes(userId)) {
      throw new ForbiddenException('You are not in this voice channel');
    }
    return participants;
  }

  async sendSignal(
    forumId: string,
    channelId: string,
    fromUserId: string,
    dto: { type: ForumVoiceSignalType; toUserId?: string; payload?: Record<string, any> },
  ) {
    const participants = await this.requireParticipant(forumId, channelId, fromUserId);
    const type = dto.type;
    let toUserId = dto.toUserId?.trim() || '';

    if (type === 'screen_share_start' || type === 'screen_share_stop') {
      toUserId = FORUM_VOICE_BROADCAST;
    } else {
      if (!toUserId || toUserId === FORUM_VOICE_BROADCAST) {
        throw new BadRequestException('toUserId (peer) is required for offer, answer, and ice');
      }
      if (!participants.includes(toUserId)) {
        throw new BadRequestException('Target user is not in this voice channel');
      }
    }

    const signal = await this.signalModel.create({
      forumId,
      channelId,
      fromUserId,
      toUserId,
      type,
      payload: dto.payload ?? {},
    });

    return { signalId: (signal as any)._id?.toString(), signal };
  }

  async listSignals(
    forumId: string,
    channelId: string,
    userId: string,
    opts?: { since?: string; limit?: number },
  ) {
    await this.requireParticipant(forumId, channelId, userId);
    const limit = Math.min(Math.max(1, opts?.limit ?? 100), 500);
    const filter: Record<string, unknown> = {
      forumId,
      channelId,
      $or: [{ toUserId: userId }, { toUserId: FORUM_VOICE_BROADCAST }],
    };
    if (opts?.since) {
      (filter as any).createdAt = { $gt: new Date(opts.since) };
    }
    const signals = await this.signalModel
      .find(filter)
      .sort({ createdAt: 1 })
      .limit(limit)
      .lean()
      .exec();

    return {
      events: signals.map((s: any) => ({
        id: s._id?.toString(),
        type: s.type,
        fromUserId: s.fromUserId,
        toUserId: s.toUserId,
        payload: s.payload ?? {},
        createdAt: s.createdAt,
      })),
    };
  }
}
