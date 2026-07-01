import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { User, UserDocument } from '../users/entities/user.entity';
import { ForumDmConversation, ForumDmConversationDocument } from './schemas/forum-dm-conversation.schema';
import { ForumDmMessage, ForumDmMessageDocument, ForumDmMessageType } from './schemas/forum-dm-message.schema';
import { ForumService } from './forum.service';

@Injectable()
export class ForumDmService {
  constructor(
    @InjectModel(ForumDmConversation.name)
    private readonly conversationModel: Model<ForumDmConversationDocument>,
    @InjectModel(ForumDmMessage.name)
    private readonly messageModel: Model<ForumDmMessageDocument>,
    @InjectModel(User.name)
    private readonly userModel: Model<UserDocument>,
    private readonly forumService: ForumService,
    private readonly cloudinaryService: CloudinaryService,
  ) {}

  private async requireUser(userId: string) {
    const user = await this.userModel.findById(userId).select('_id username avatar role').lean().exec();
    if (!user) throw new NotFoundException('User not found');
    return user as any;
  }

  async getOrCreateConversation(meId: string, otherUserId: string): Promise<ForumDmConversationDocument> {
    if (!meId || !otherUserId) throw new BadRequestException('Invalid user id(s)');
    if (meId === otherUserId) throw new BadRequestException('Cannot start DM with yourself');
    await Promise.all([this.requireUser(meId), this.requireUser(otherUserId)]);

    const participants = [meId, otherUserId].sort();
    let convo = await this.conversationModel
      .findOne({ participantIds: participants })
      .exec();
    if (!convo) {
      convo = await this.conversationModel.create({
        participantIds: participants,
        lastMessageId: null,
        lastMessageAt: null,
      });
    }
    return convo;
  }

  async listMyConversations(meId: string, opts?: { limit?: number; offset?: number }) {
    const limit = Math.min(Math.max(1, opts?.limit ?? 30), 100);
    const offset = Math.max(0, opts?.offset ?? 0);

    const [items, total] = await Promise.all([
      this.conversationModel
        .find({ participantIds: meId, hiddenBy: { $ne: meId } })
        .sort({ lastMessageAt: -1, updatedAt: -1 })
        .skip(offset)
        .limit(limit)
        .lean()
        .exec(),
      this.conversationModel.countDocuments({ participantIds: meId, hiddenBy: { $ne: meId } }).exec(),
    ]);

    // hydrate other participant profile for UI
    const otherIds = new Set<string>();
    for (const c of items) {
      const p = (c as any).participantIds ?? [];
      for (const id of p) if (id && id !== meId) otherIds.add(String(id));
    }
    const users = await this.userModel.find({ _id: { $in: Array.from(otherIds) } }).select('_id username avatar role').lean().exec();
    const usersMap = new Map(users.map((u: any) => [u._id.toString(), u]));

    const conversations = items.map((c: any) => {
      const otherId = (c.participantIds ?? []).find((x: string) => x !== meId) ?? null;
      const other = otherId ? usersMap.get(String(otherId)) : null;
      return {
        ...c,
        id: c._id?.toString(),
        otherUser: other
          ? {
              userId: other._id?.toString(),
              username: other.username ?? '',
              avatar: other.avatar ?? '',
              role: other.role ?? 'user',
            }
          : null,
      };
    });

    return { conversations, total };
  }

  /**
   * "Friends" côté front = personnes avec qui j'ai une conversation DM,
   * sans notion de relation "sociale" (Discord-like DM contacts).
   */
  async listMyFriends(meId: string, opts?: { limit?: number; offset?: number }) {
    const limit = Math.min(Math.max(1, opts?.limit ?? 30), 100);
    const offset = Math.max(0, opts?.offset ?? 0);

    const [convos, total] = await Promise.all([
      this.conversationModel
        .find({ participantIds: meId, hiddenBy: { $ne: meId } })
        .sort({ lastMessageAt: -1, updatedAt: -1 })
        .skip(offset)
        .limit(limit)
        .select({ participantIds: 1 })
        .lean()
        .exec(),
      this.conversationModel.countDocuments({ participantIds: meId, hiddenBy: { $ne: meId } }).exec(),
    ]);

    const orderedOtherIds: string[] = [];
    const seen = new Set<string>();
    for (const c of convos as any[]) {
      const otherId = (c.participantIds ?? []).find((x: string) => x !== meId) ?? null;
      if (!otherId) continue;
      if (seen.has(otherId)) continue;
      seen.add(otherId);
      orderedOtherIds.push(String(otherId));
    }

    const users = await this.userModel
      .find({ _id: { $in: orderedOtherIds } })
      .select('_id username avatar role')
      .lean()
      .exec();
    const usersMap = new Map(users.map((u: any) => [u._id.toString(), u]));

    const friends = orderedOtherIds.map((otherId) => {
      const other = usersMap.get(otherId);
      return {
        userId: otherId,
        username: other?.username ?? '',
        avatar: other?.avatar ?? '',
        role: other?.role ?? 'user',
      };
    });

    return { friends, total };
  }

  async listMessages(meId: string, conversationId: string, opts?: { limit?: number; offset?: number }) {
    const convo = await this.conversationModel.findById(conversationId).lean().exec();
    if (!convo) throw new NotFoundException('Conversation not found');
    const participants = (convo as any).participantIds ?? [];
    if (!participants.includes(meId)) throw new ForbiddenException('Not a participant');

    const limit = Math.min(Math.max(1, opts?.limit ?? 50), 200);
    const offset = Math.max(0, opts?.offset ?? 0);
    const [items, total] = await Promise.all([
      this.messageModel
        .find({ conversationId, isDeleted: { $ne: true } })
        .sort({ createdAt: -1 })
        .skip(offset)
        .limit(limit)
        .lean()
        .exec(),
      this.messageModel.countDocuments({ conversationId, isDeleted: { $ne: true } }).exec(),
    ]);

    const senderIds = [...new Set(items.map((m: any) => String(m.senderId)).filter(Boolean))];
    const users = await this.userModel.find({ _id: { $in: senderIds } }).select('_id username avatar role').lean().exec();
    const usersMap = new Map(users.map((u: any) => [u._id.toString(), u]));

    const messages = items.map((m: any) => {
      const u = usersMap.get(String(m.senderId));
      return {
        ...m,
        id: m._id?.toString(),
        sender: u
          ? { userId: u._id?.toString(), username: u.username ?? '', avatar: u.avatar ?? '', role: u.role ?? 'user' }
          : { userId: String(m.senderId), username: '', avatar: '', role: 'user' },
      };
    });

    return { messages, total };
  }

  private inferDmTypeFromMime(mime?: string | null): ForumDmMessageType {
    const m = (mime ?? '').toLowerCase();
    if (m.startsWith('image/')) return 'image';
    if (m.startsWith('video/')) return 'video';
    if (m.startsWith('audio/')) return 'audio';
    if (m) return 'file';
    return 'text';
  }

  async sendMessage(
    meId: string,
    conversationId: string,
    body: { content?: string; type?: ForumDmMessageType; metadata?: Record<string, any> },
    mediaFile?: any,
  ) {
    const convo = await this.conversationModel.findById(conversationId).exec();
    if (!convo) throw new NotFoundException('Conversation not found');
    const participants = (convo as any).participantIds ?? [];
    if (!participants.includes(meId)) throw new ForbiddenException('Not a participant');

    const content = (body?.content ?? '').toString();
    let mediaUrl: string | null = null;
    let mediaMime: string | null = null;
    let filename: string | null = null;
    let size: number | null = null;

    if (mediaFile?.buffer && mediaFile?.mimetype) {
      const upload = await this.cloudinaryService.uploadForumMedia(mediaFile);
      mediaUrl = upload?.url ?? (upload as any)?.secure_url ?? null;
      mediaMime = mediaFile.mimetype ?? null;
      filename = mediaFile.originalname ?? null;
      size = typeof mediaFile.size === 'number' ? mediaFile.size : null;
    }

    const type = (body?.type && body.type !== 'system')
      ? body.type
      : this.inferDmTypeFromMime(mediaMime);

    if (type !== 'call' && !content.trim() && !mediaUrl) {
      throw new BadRequestException('content or media is required');
    }

    const msg = await this.messageModel.create({
      conversationId,
      senderId: meId,
      type,
      content,
      mediaUrl,
      mediaMime,
      filename,
      size,
      metadata: body?.metadata ?? {},
    });

    (convo as any).lastMessageId = (msg as any)._id?.toString();
    (convo as any).lastMessageAt = new Date();
    await convo.save();

    return {
      messageId: (msg as any)._id?.toString(),
      message: {
        ...(msg.toObject ? msg.toObject() : (msg as any)),
        id: (msg as any)._id?.toString(),
      },
    };
  }

  async addReaction(
    meId: string,
    conversationId: string,
    messageId: string,
    emoji: string,
  ): Promise<void> {
    const convo = await this.conversationModel.findById(conversationId).lean().exec();
    if (!convo) throw new NotFoundException('Conversation not found');
    const participantIds = (convo as any).participantIds ?? [];
    if (!participantIds.includes(meId)) throw new ForbiddenException('Not a participant');

    const message = await this.messageModel.findOne({
      _id: messageId,
      conversationId,
      isDeleted: { $ne: true },
    }).exec();
    if (!message) throw new NotFoundException('Message not found');

    const reactions = (message as any).reactions || [];
    const reactionIndex = reactions.findIndex((r: any) => r.emoji === emoji);

    if (reactionIndex === -1) {
      reactions.push({
        emoji,
        userIds: [meId],
        count: 1,
      });
    } else {
      const reaction = reactions[reactionIndex];
      if (reaction.userIds.includes(meId)) {
        reaction.userIds = reaction.userIds.filter((id: string) => id !== meId);
        reaction.count = Math.max(0, reaction.count - 1);
        if (reaction.count === 0) {
          reactions.splice(reactionIndex, 1);
        }
      } else {
        reaction.userIds.push(meId);
        reaction.count += 1;
      }
    }

    (message as any).reactions = reactions;
    await message.save();
  }

  async translateMessage(
    meId: string,
    conversationId: string,
    messageId: string,
    targetLanguage: string,
  ): Promise<{ translatedContent: string; fromLang: string; toLang: string }> {
    if (!targetLanguage?.trim()) {
      throw new BadRequestException('targetLanguage is required');
    }

    const convo = await this.conversationModel.findById(conversationId).lean().exec();
    if (!convo) throw new NotFoundException('Conversation not found');
    const participantIds = (convo as any).participantIds ?? [];
    if (!participantIds.includes(meId)) throw new ForbiddenException('Not a participant');

    const message = await this.messageModel.findOne({
      _id: messageId,
      conversationId,
      isDeleted: { $ne: true },
    }).exec();
    if (!message) throw new NotFoundException('Message not found');

    const content = ((message as any).content ?? '').toString().trim();
    if (!content) {
      throw new BadRequestException('Message has no translatable content');
    }

    const translations = (message as any).translatedContent || [];
    const normalizedLang = targetLanguage.trim().toLowerCase();
    const cached = translations.find((t: any) => t.lang?.toLowerCase() === normalizedLang);
    if (cached) {
      return { translatedContent: cached.text, fromLang: cached.fromLang ?? 'unknown', toLang: normalizedLang };
    }

    const result = await this.forumService.translateTextWithAI(content, targetLanguage);
    const translatedText = result.translatedContent ?? content;

    const updatedTranslations = [...translations, { lang: normalizedLang, text: translatedText }].slice(-10);
    (message as any).translatedContent = updatedTranslations;
    await message.save();

    return result;
  }
}

