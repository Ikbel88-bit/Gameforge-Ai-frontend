import { Injectable, BadRequestException, ForbiddenException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ForumChannel, ForumChannelDocument, ChannelType } from './schemas/forum-channel.schema';
import { ForumMessage, ForumMessageDocument, MessageType } from './schemas/forum-message.schema';
import { ForumService } from './forum.service';

export interface CreateChannelDto {
  name: string;
  type?: ChannelType;
  description?: string;
  isNSFW?: boolean;
  slowModeSeconds?: number;
  parentId?: string;
}

export interface CreateMessageDto {
  content: string;
  type?: MessageType;
  replyToMessageId?: string;
  attachments?: Array<{
    type: 'image' | 'file' | 'link';
    url: string;
    filename?: string;
    size?: number;
  }>;
}

export interface CreateThreadRoomDto {
  name: string;
  type?: 'text' | 'voice';
  description?: string;
}

@Injectable()
export class ForumChatService {
  constructor(
    @InjectModel(ForumChannel.name)
    private readonly channelModel: Model<ForumChannelDocument>,
    @InjectModel(ForumMessage.name)
    private readonly messageModel: Model<ForumMessageDocument>,
    private readonly forumService: ForumService,
  ) {}

  async createChannel(forumId: string, userId: string, dto: CreateChannelDto): Promise<ForumChannelDocument> {
    // Vérifier permissions (admin seulement pour créer channels)
    // Cette logique sera ajoutée dans le contrôleur

    const channelCount = await this.channelModel.countDocuments({ forumId });
    const channel = await this.channelModel.create({
      forumId,
      name: dto.name,
      type: dto.type || 'text',
      description: dto.description || '',
      position: channelCount,
      isNSFW: dto.isNSFW || false,
      slowModeSeconds: dto.slowModeSeconds || undefined,
      parentId: dto.parentId ?? undefined,
    });

    const t: ChannelType = dto.type || 'text';
    if (t === 'text' || t === 'forum') {
      const { thread } = await this.forumService.createThreadWithFirstPost(userId, {
        title: `#${dto.name}`,
        content: `Bienvenue dans le salon **${dto.name}**.`,
      });
      const tid = (thread as { _id?: { toString: () => string } })._id?.toString();
      if (tid) {
        channel.settings = {
          ...(channel.settings || {}),
          linkedThreadId: tid,
          forumId,
        };
        await channel.save();
      }
    }

    return channel;
  }

  async ensureLinkedThreadForTextChannel(
    forumId: string,
    channelId: string,
    userId: string,
  ): Promise<ForumChannelDocument> {
    const channel = await this.channelModel.findOne({ _id: channelId, forumId, isActive: true });
    if (!channel) {
      throw new BadRequestException('Channel not found');
    }
    const t = channel.type;
    if (t !== 'text' && t !== 'forum') {
      throw new BadRequestException('Only text or forum channels can be linked to a thread');
    }
    const existing = channel.settings?.linkedThreadId;
    if (existing != null && String(existing).trim() !== '') {
      return channel;
    }
    const { thread } = await this.forumService.createThreadWithFirstPost(userId, {
      title: `#${channel.name}`,
      content: `Bienvenue dans le salon **${channel.name}**.`,
    });
    const tid = (thread as { _id?: { toString: () => string } })._id?.toString();
    if (!tid) {
      throw new BadRequestException('Could not create thread for channel');
    }
    channel.settings = { ...(channel.settings || {}), linkedThreadId: tid, forumId };
    await channel.save();
    return channel;
  }

  async getChannels(forumId: string): Promise<ForumChannelDocument[]> {
    return this.channelModel
      .find({ forumId, isActive: true })
      .sort({ position: 1 })
      .lean();
  }

  async createThreadRoom(
    threadId: string,
    _userId: string,
    dto: CreateThreadRoomDto,
  ): Promise<ForumChannelDocument> {
    const roomCount = await this.channelModel.countDocuments({
      threadId,
      isActive: true,
      'settings.isThreadRoom': true,
    });
    const type = (dto.type ?? 'text') as ChannelType;
    return this.channelModel.create({
      forumId: threadId,
      threadId,
      name: dto.name,
      type,
      description: dto.description || '',
      position: roomCount,
      isNSFW: false,
      settings: {
        isThreadRoom: true,
      },
    });
  }

  async ensureDefaultThreadRoom(threadId: string, userId: string): Promise<ForumChannelDocument> {
    const existing = await this.channelModel
      .findOne({
        threadId,
        isActive: true,
        type: 'voice',
        'settings.isThreadRoom': true,
        'settings.isDefaultVoiceRoom': true,
      })
      .exec();
    if (existing) return existing;
    const room = await this.createThreadRoom(threadId, userId, {
      name: 'Salon Vocal',
      type: 'voice',
      description: 'Default voice room for this thread',
    });
    room.settings = {
      ...(room.settings || {}),
      isThreadRoom: true,
      isDefaultVoiceRoom: true,
    };
    await room.save();
    return room;
  }

  async getThreadRooms(threadId: string): Promise<ForumChannelDocument[]> {
    return this.channelModel
      .find({
        threadId,
        isActive: true,
        'settings.isThreadRoom': true,
      })
      .sort({ position: 1, createdAt: 1 })
      .lean();
  }

  async createMessage(
    forumId: string,
    channelId: string,
    userId: string,
    dto: CreateMessageDto,
  ): Promise<ForumMessageDocument> {
    // Vérifier que le channel existe et appartient au forum
    const channel = await this.channelModel.findOne({ _id: channelId, forumId, isActive: true }).lean();
    if (!channel) {
      throw new BadRequestException('Channel not found');
    }

    // Créer le message
    const message = await this.messageModel.create({
      forumId,
      channelId,
      userId,
      type: dto.type || 'user',
      content: dto.content,
      replyToMessageId: dto.replyToMessageId || undefined,
      attachments: dto.attachments || [],
      mentions: this.extractMentions(dto.content),
    });

    return message;
  }

  async getMessages(
    forumId: string,
    channelId: string,
    limit: number = 50,
    before?: string,
  ): Promise<ForumMessageDocument[]> {
    const filter: any = { forumId, channelId, isDeleted: { $ne: true } };

    if (before) {
      filter.createdAt = { $lt: new Date(before) };
    }

    return this.messageModel
      .find(filter)
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('userId', 'username avatar')
      .lean();
  }

  async joinVoiceChannel(forumId: string, channelId: string, userId: string): Promise<ForumChannelDocument> {
    const channel = await this.channelModel.findOne({ _id: channelId, forumId, type: 'voice', isActive: true });
    if (!channel) {
      throw new BadRequestException('Voice channel not found');
    }

    const participants = new Set<string>(channel.settings?.participants || []);
    participants.add(userId);
    const voiceStates = { ...(channel.settings?.voiceStates || {}) };
    voiceStates[userId] = { muted: false, deafened: false };
    channel.settings = { ...channel.settings, participants: Array.from(participants), voiceStates };
    await channel.save();

    return channel;
  }

  async leaveVoiceChannel(forumId: string, channelId: string, userId: string): Promise<ForumChannelDocument> {
    const channel = await this.channelModel.findOne({ _id: channelId, forumId, type: 'voice', isActive: true });
    if (!channel) {
      throw new BadRequestException('Voice channel not found');
    }

    const participants = new Set<string>(channel.settings?.participants || []);
    participants.delete(userId);
    const voiceStates = { ...(channel.settings?.voiceStates || {}) };
    delete voiceStates[userId];
    channel.settings = { ...channel.settings, participants: Array.from(participants), voiceStates };
    await channel.save();

    return channel;
  }

  async getVoiceChannelParticipants(forumId: string, channelId: string): Promise<string[]> {
    const channel = await this.channelModel.findOne({ _id: channelId, forumId, type: 'voice', isActive: true });
    if (!channel) {
      throw new BadRequestException('Voice channel not found');
    }
    return channel.settings?.participants || [];
  }

  async getVoiceChannelParticipantsWithStates(
    forumId: string,
    channelId: string,
  ): Promise<{ participants: string[]; voiceStates: Record<string, { muted?: boolean; deafened?: boolean }> }> {
    const channel = await this.channelModel.findOne({ _id: channelId, forumId, type: 'voice', isActive: true });
    if (!channel) {
      throw new BadRequestException('Voice channel not found');
    }
    return {
      participants: channel.settings?.participants || [],
      voiceStates: channel.settings?.voiceStates || {},
    };
  }

  async patchVoiceParticipantState(
    forumId: string,
    channelId: string,
    userId: string,
    dto: { muted?: boolean; deafened?: boolean },
  ): Promise<{ voiceState: { muted: boolean; deafened: boolean }; channel: ForumChannelDocument }> {
    const channel = await this.channelModel.findOne({ _id: channelId, forumId, type: 'voice', isActive: true });
    if (!channel) {
      throw new BadRequestException('Voice channel not found');
    }
    const participants: string[] = channel.settings?.participants || [];
    if (!participants.includes(userId)) {
      throw new ForbiddenException('You are not in this voice channel');
    }
    const voiceStates: Record<string, { muted: boolean; deafened: boolean }> = {
      ...(channel.settings?.voiceStates || {}),
    };
    const cur = voiceStates[userId] || { muted: false, deafened: false };
    const next = {
      muted: dto.muted !== undefined ? !!dto.muted : cur.muted,
      deafened: dto.deafened !== undefined ? !!dto.deafened : cur.deafened,
    };
    voiceStates[userId] = next;
    channel.settings = { ...channel.settings, voiceStates };
    await channel.save();
    return { voiceState: next, channel };
  }

  async editMessage(
    forumId: string,
    channelId: string,
    messageId: string,
    userId: string,
    newContent: string,
  ): Promise<ForumMessageDocument> {
    const message = await this.messageModel.findOne({
      _id: messageId,
      forumId,
      channelId,
      userId,
      isDeleted: { $ne: true }
    });

    if (!message) {
      throw new BadRequestException('Message not found or not owned by user');
    }

    message.content = newContent;
    message.isEdited = true;
    message.editedAt = new Date();
    message.mentions = this.extractMentions(newContent);

    await message.save();

    return message;
  }

  async deleteMessage(
    forumId: string,
    channelId: string,
    messageId: string,
    userId: string,
    isModerator: boolean = false,
  ): Promise<void> {
    const message = await this.messageModel.findOne({
      _id: messageId,
      forumId,
      channelId,
      isDeleted: { $ne: true }
    });

    if (!message) {
      throw new BadRequestException('Message not found');
    }

    if (!isModerator && message.userId !== userId) {
      throw new ForbiddenException('Cannot delete other users messages');
    }

    message.isDeleted = true;
    message.deletedAt = new Date();
    message.deletedBy = userId;
    await message.save();
  }

  async addReaction(
    forumId: string,
    channelId: string,
    messageId: string,
    userId: string,
    emoji: string,
  ): Promise<void> {
    const message = await this.messageModel.findOne({
      _id: messageId,
      forumId,
      channelId,
      isDeleted: { $ne: true }
    });

    if (!message) {
      throw new BadRequestException('Message not found');
    }

    const reactions = message.reactions || [];
    const reactionIndex = reactions.findIndex(r => r.emoji === emoji);

    if (reactionIndex === -1) {
      // Nouvelle réaction
      reactions.push({
        emoji,
        userIds: [userId],
        count: 1,
      });
    } else {
      const reaction = reactions[reactionIndex];
      if (reaction.userIds.includes(userId)) {
        // Retirer la réaction
        reaction.userIds = reaction.userIds.filter(id => id !== userId);
        reaction.count--;

        if (reaction.count === 0) {
          reactions.splice(reactionIndex, 1);
        }
      } else {
        // Ajouter la réaction
        reaction.userIds.push(userId);
        reaction.count++;
      }
    }

    message.reactions = reactions;
    await message.save();
  }

  private extractMentions(content: string): string[] {
    const mentionRegex = /@(\w+)/g;
    const mentions: string[] = [];
    let match;

    while ((match = mentionRegex.exec(content)) !== null) {
      mentions.push(match[1]);
    }

    return mentions;
  }

  async searchMessages(
    forumId: string,
    query: string,
    channelId?: string,
    userId?: string,
    limit: number = 20,
  ): Promise<ForumMessageDocument[]> {
    const filter: any = {
      forumId,
      isDeleted: { $ne: true },
      $text: { $search: query }
    };

    if (channelId) filter.channelId = channelId;
    if (userId) filter.userId = userId;

    return this.messageModel
      .find(filter, { score: { $meta: 'textScore' } })
      .sort({ score: { $meta: 'textScore' }, createdAt: -1 })
      .limit(limit)
      .lean();
  }
}