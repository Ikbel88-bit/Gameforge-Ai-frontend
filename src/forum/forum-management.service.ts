import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Forum, ForumDocument } from './schemas/forum.schema';

export interface CreateForumDto {
  name: string;
  description?: string;
  isPublic?: boolean;
  icon?: string;
  banner?: string;
}

@Injectable()
export class ForumManagementService {
  constructor(
    @InjectModel(Forum.name)
    private readonly forumModel: Model<ForumDocument>,
  ) {}

  async createForum(ownerId: string, dto: CreateForumDto): Promise<ForumDocument> {
    // Vérifier si le nom est unique
    const existingForum = await this.forumModel.findOne({ name: dto.name });
    if (existingForum) {
      throw new BadRequestException('Forum name already exists');
    }

    const forum = await this.forumModel.create({
      name: dto.name,
      description: dto.description || '',
      ownerId,
      adminIds: [ownerId], // Le propriétaire est aussi admin
      memberIds: [ownerId],
      isPublic: dto.isPublic ?? true,
      icon: dto.icon || '',
      banner: dto.banner || '',
      settings: {
        allowInvites: true,
        requireVerification: false,
        maxChannels: 50,
      },
      stats: {
        memberCount: 1, // Le propriétaire compte comme membre
        channelCount: 0,
        messageCount: 0,
      },
    });

    return forum;
  }

  async getForum(forumId: string): Promise<ForumDocument> {
    const forum = await this.forumModel.findById(forumId);
    if (!forum) {
      throw new NotFoundException('Forum not found');
    }
    return forum;
  }

  async getUserForums(userId: string): Promise<ForumDocument[]> {
    return this.forumModel.find({
      $or: [
        { ownerId: userId },
        { adminIds: userId },
        { memberIds: userId },
        { isPublic: true }
      ]
    }).sort({ createdAt: -1 });
  }

  async getPublicForums(): Promise<ForumDocument[]> {
    return this.forumModel.find({ isPublic: true }).sort({ createdAt: -1 });
  }

  async updateForum(forumId: string, userId: string, updates: Partial<CreateForumDto>): Promise<ForumDocument> {
    const forum = await this.getForum(forumId);

    // Vérifier permissions (owner ou admin seulement)
    if (forum.ownerId !== userId && !forum.adminIds.includes(userId)) {
      throw new ForbiddenException('Not authorized to update this forum');
    }

    // Vérifier unicité du nom si changé
    if (updates.name && updates.name !== forum.name) {
      const existingForum = await this.forumModel.findOne({ name: updates.name });
      if (existingForum) {
        throw new BadRequestException('Forum name already exists');
      }
    }

    Object.assign(forum, updates);
    return forum.save();
  }

  async deleteForum(forumId: string, userId: string): Promise<void> {
    const forum = await this.getForum(forumId);

    // Seulement le propriétaire peut supprimer
    if (forum.ownerId !== userId) {
      throw new ForbiddenException('Only the owner can delete this forum');
    }

    await this.forumModel.findByIdAndDelete(forumId);
  }

  async addAdmin(forumId: string, ownerId: string, adminId: string): Promise<ForumDocument> {
    const forum = await this.getForum(forumId);

    if (forum.ownerId !== ownerId) {
      throw new ForbiddenException('Only the owner can add admins');
    }

    if (!forum.adminIds.includes(adminId)) {
      forum.adminIds.push(adminId);
      return forum.save();
    }

    return forum;
  }

  async removeAdmin(forumId: string, ownerId: string, adminId: string): Promise<ForumDocument> {
    const forum = await this.getForum(forumId);

    if (forum.ownerId !== ownerId) {
      throw new ForbiddenException('Only the owner can remove admins');
    }

    if (adminId === ownerId) {
      throw new BadRequestException('Cannot remove owner from admins');
    }

    forum.adminIds = forum.adminIds.filter(id => id !== adminId);
    return forum.save();
  }

  async inviteUserToForum(forumId: string, inviterId: string, inviteeId: string): Promise<ForumDocument> {
    const forum = await this.getForum(forumId);
    const isOwner = forum.ownerId === inviterId;
    const isAdmin = forum.adminIds.includes(inviterId);
    const isMember = (forum.memberIds || []).includes(inviterId);

    if (!isOwner && !isAdmin && !(forum.settings?.allowInvites && isMember)) {
      throw new ForbiddenException('You are not allowed to invite users to this forum');
    }

    if ((forum.memberIds || []).includes(inviteeId)) {
      return forum;
    }

    forum.memberIds = [...new Set([...(forum.memberIds || []), inviteeId])];
    forum.stats = {
      ...forum.stats,
      memberCount: (forum.stats?.memberCount || 0) + 1,
    };

    return forum.save();
  }

  async listForumMembers(forumId: string): Promise<string[]> {
    const forum = await this.getForum(forumId);
    return forum.memberIds || [];
  }

  async checkUserPermission(forumId: string, userId: string): Promise<{ isOwner: boolean; isAdmin: boolean; canAccess: boolean }> {
    const forum = await this.getForum(forumId);

    const isOwner = forum.ownerId === userId;
    const isAdmin = forum.adminIds.includes(userId);
    const isMember = (forum.memberIds || []).includes(userId);
    const canAccess = isOwner || isAdmin || isMember || forum.isPublic;

    return { isOwner, isAdmin, canAccess };
  }

  async updateStats(forumId: string, updates: { memberCount?: number; channelCount?: number; messageCount?: number }): Promise<void> {
    await this.forumModel.findByIdAndUpdate(forumId, {
      $inc: {
        'stats.memberCount': updates.memberCount || 0,
        'stats.channelCount': updates.channelCount || 0,
        'stats.messageCount': updates.messageCount || 0,
      }
    });
  }
}