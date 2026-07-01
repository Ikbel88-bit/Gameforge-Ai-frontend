import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from '../users/entities/user.entity';
import { ForumCallSession, ForumCallSessionDocument, ForumCallType } from './schemas/forum-call-session.schema';
import { ForumCallSignal, ForumCallSignalDocument, ForumCallSignalType } from './schemas/forum-call-signal.schema';

@Injectable()
export class ForumCallService {
  constructor(
    @InjectModel(ForumCallSession.name)
    private readonly callModel: Model<ForumCallSessionDocument>,
    @InjectModel(ForumCallSignal.name)
    private readonly signalModel: Model<ForumCallSignalDocument>,
    @InjectModel(User.name)
    private readonly userModel: Model<UserDocument>,
  ) {}

  private async requireUser(userId: string) {
    const u = await this.userModel.findById(userId).select('_id').lean().exec();
    if (!u) throw new NotFoundException('User not found');
  }

  async createCall(callerId: string, calleeId: string, callType: ForumCallType = 'voice') {
    if (!callerId || !calleeId) throw new BadRequestException('Invalid user id(s)');
    if (callerId === calleeId) throw new BadRequestException('Cannot call yourself');
    await Promise.all([this.requireUser(callerId), this.requireUser(calleeId)]);

    const call = await this.callModel.create({
      callerId,
      calleeId,
      callType,
      status: 'ringing',
    });

    await this.signalModel.create({
      callId: (call as any)._id?.toString(),
      fromUserId: callerId,
      toUserId: calleeId,
      type: 'ring',
      payload: { callType },
    });

    return { callId: (call as any)._id?.toString(), call };
  }

  private async requireParticipant(callId: string, meId: string) {
    const call = await this.callModel.findById(callId).exec();
    if (!call) throw new NotFoundException('Call not found');
    const isParticipant = (call as any).callerId === meId || (call as any).calleeId === meId;
    if (!isParticipant) throw new ForbiddenException('Not a participant');
    return call;
  }

  async sendSignal(callId: string, fromUserId: string, dto: { type: ForumCallSignalType; payload?: Record<string, any> }) {
    const call = await this.requireParticipant(callId, fromUserId);
    const callerId = (call as any).callerId;
    const calleeId = (call as any).calleeId;
    const toUserId = fromUserId === callerId ? calleeId : callerId;

    const type = dto.type;
    if (!type) throw new BadRequestException('type is required');

    // State transitions
    if (type === 'accept') {
      (call as any).status = 'active';
      (call as any).startedAt = new Date();
      await call.save();
    } else if (type === 'reject') {
      (call as any).status = 'rejected';
      (call as any).endedAt = new Date();
      await call.save();
    } else if (type === 'hangup') {
      (call as any).status = 'ended';
      (call as any).endedAt = new Date();
      await call.save();
    }

    const signal = await this.signalModel.create({
      callId,
      fromUserId,
      toUserId,
      type,
      payload: dto.payload ?? {},
    });

    return { signalId: (signal as any)._id?.toString(), signal };
  }

  async listEvents(callId: string, meId: string, opts?: { since?: string; limit?: number }) {
    await this.requireParticipant(callId, meId);
    const limit = Math.min(Math.max(1, opts?.limit ?? 100), 500);
    const filter: any = { callId, toUserId: meId };
    if (opts?.since) {
      filter.createdAt = { $gt: new Date(opts.since) };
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

