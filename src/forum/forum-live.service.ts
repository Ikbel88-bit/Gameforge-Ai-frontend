import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from '../users/entities/user.entity';
import { ForumLiveSession, ForumLiveSessionDocument } from './schemas/forum-live-session.schema';

@Injectable()
export class ForumLiveService {
  constructor(
    @InjectModel(ForumLiveSession.name)
    private readonly liveModel: Model<ForumLiveSessionDocument>,
    @InjectModel(User.name)
    private readonly userModel: Model<UserDocument>,
  ) {}

  private async requireUser(userId: string) {
    const u = await this.userModel.findById(userId).select('_id username avatar role').lean().exec();
    if (!u) throw new NotFoundException('User not found');
    return u as any;
  }

  async createLive(hostId: string, dto: { title: string; description?: string; forumId?: string }) {
    await this.requireUser(hostId);
    const title = (dto.title ?? '').trim();
    if (!title) throw new BadRequestException('title is required');
    const live = await this.liveModel.create({
      hostId,
      forumId: dto.forumId?.trim() || null,
      title,
      description: (dto.description ?? '').trim(),
      status: 'scheduled',
      viewerIds: [],
    });
    return { liveId: (live as any)._id?.toString(), live };
  }

  async listLives(opts?: { forumId?: string; status?: 'scheduled' | 'live' | 'ended'; limit?: number; offset?: number }) {
    const limit = Math.min(Math.max(1, opts?.limit ?? 20), 100);
    const offset = Math.max(0, opts?.offset ?? 0);
    const filter: any = {};
    if (opts?.forumId) filter.forumId = opts.forumId;
    if (opts?.status) filter.status = opts.status;
    const [items, total] = await Promise.all([
      this.liveModel.find(filter).sort({ createdAt: -1 }).skip(offset).limit(limit).lean().exec(),
      this.liveModel.countDocuments(filter).exec(),
    ]);

    const hostIds = [...new Set(items.map((l: any) => String(l.hostId)).filter(Boolean))];
    const hosts = await this.userModel.find({ _id: { $in: hostIds } }).select('_id username avatar role').lean().exec();
    const hostsMap = new Map(hosts.map((u: any) => [u._id.toString(), u]));

    const lives = items.map((l: any) => {
      const host = hostsMap.get(String(l.hostId));
      return {
        ...l,
        id: l._id?.toString(),
        host: host
          ? { userId: host._id?.toString(), username: host.username ?? '', avatar: host.avatar ?? '', role: host.role ?? 'user' }
          : null,
        viewerCount: Array.isArray(l.viewerIds) ? l.viewerIds.length : 0,
      };
    });
    return { lives, total };
  }

  async getLive(liveId: string) {
    const live = await this.liveModel.findById(liveId).lean().exec();
    if (!live) throw new NotFoundException('Live not found');
    const host = await this.userModel.findById((live as any).hostId).select('_id username avatar role').lean().exec();
    return {
      live: {
        ...live,
        id: (live as any)._id?.toString(),
        host: host
          ? { userId: (host as any)._id?.toString(), username: (host as any).username ?? '', avatar: (host as any).avatar ?? '', role: (host as any).role ?? 'user' }
          : null,
        viewerCount: Array.isArray((live as any).viewerIds) ? (live as any).viewerIds.length : 0,
      },
    };
  }

  async startLive(liveId: string, meId: string) {
    const live = await this.liveModel.findById(liveId).exec();
    if (!live) throw new NotFoundException('Live not found');
    if ((live as any).hostId !== meId) throw new ForbiddenException('Only host can start live');
    (live as any).status = 'live';
    (live as any).startedAt = new Date();
    await live.save();
    return { success: true, live };
  }

  async endLive(liveId: string, meId: string) {
    const live = await this.liveModel.findById(liveId).exec();
    if (!live) throw new NotFoundException('Live not found');
    if ((live as any).hostId !== meId) throw new ForbiddenException('Only host can end live');
    (live as any).status = 'ended';
    (live as any).endedAt = new Date();
    await live.save();
    return { success: true, live };
  }

  async joinLive(liveId: string, meId: string) {
    await this.requireUser(meId);
    const live = await this.liveModel.findById(liveId).exec();
    if (!live) throw new NotFoundException('Live not found');
    const set = new Set<string>((live as any).viewerIds ?? []);
    set.add(meId);
    (live as any).viewerIds = Array.from(set);
    await live.save();
    return { success: true, viewerCount: (live as any).viewerIds.length };
  }

  async leaveLive(liveId: string, meId: string) {
    const live = await this.liveModel.findById(liveId).exec();
    if (!live) throw new NotFoundException('Live not found');
    const set = new Set<string>((live as any).viewerIds ?? []);
    set.delete(meId);
    (live as any).viewerIds = Array.from(set);
    await live.save();
    return { success: true, viewerCount: (live as any).viewerIds.length };
  }
}

