import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ProofOfPlayNotificationDto } from './dto/proof-of-play-notification.dto';
import { Notification, NotificationDocument } from './schemas/notification.schema';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<NotificationDocument>,
  ) {}

  async listForUser(userId: string) {
    const items = await this.notificationModel
      .find({ userId })
      .sort({ createdAt: -1 })
      .lean();

    return { success: true, data: items };
  }

  async markRead(params: { userId: string; notificationId: string; isRead: boolean }) {
    await this.notificationModel.updateOne(
      { _id: params.notificationId, userId: params.userId },
      { $set: { isRead: params.isRead } },
    );
    return { success: true };
  }

  async markAllRead(userId: string) {
    await this.notificationModel.updateMany({ userId, isRead: false }, { $set: { isRead: true } });
    return { success: true };
  }

  async clearAll(userId: string) {
    await this.notificationModel.deleteMany({ userId });
    return { success: true };
  }

  async createForUsers(params: {
    userIds: string[];
    title: string;
    message: string;
    type?: 'info' | 'success' | 'warning' | 'error';
    data?: any;
  }) {
    const ids = Array.isArray(params.userIds) ? params.userIds.filter(Boolean) : [];
    if (!ids.length) return { success: true, data: { created: 0 } };

    const docs = ids.map((userId) => ({
      userId,
      title: params.title,
      message: params.message,
      type: params.type ?? 'info',
      data: params.data ?? null,
      isRead: false,
    }));

    await this.notificationModel.insertMany(docs, { ordered: false });
    return { success: true, data: { created: docs.length } };
  }

  private async createForUser(params: {
    userId: string;
    title: string;
    message: string;
    type?: 'info' | 'success' | 'warning' | 'error';
    data?: any;
  }) {
    if (!params.userId) return { success: true, data: { created: 0 } };
    await this.notificationModel.create({
      userId: params.userId,
      title: params.title,
      message: params.message,
      type: params.type ?? 'info',
      data: params.data ?? null,
      isRead: false,
    });
    return { success: true, data: { created: 1 } };
  }

  async createThreadReplyNotification(params: any) {
    return this.createForUser({
      userId: params.userId,
      title: 'New thread reply',
      message: `${params.authorUsername || 'Someone'} replied in "${params.threadTitle || 'thread'}"`,
      type: 'info',
      data: {
        kind: 'forum_thread_reply',
        ...params,
      },
    });
  }

  async createMentionNotification(params: any) {
    return this.createForUser({
      userId: params.userId,
      title: 'You were mentioned',
      message: `${params.authorUsername || 'Someone'} mentioned you in "${params.threadTitle || 'a thread'}"`,
      type: 'info',
      data: {
        kind: 'forum_mention',
        ...params,
      },
    });
  }

  async createReportNotification(params: any) {
    return this.createForUser({
      userId: params.userId,
      title: 'New forum report',
      message: params.message || 'A new moderation report was created.',
      type: 'warning',
      data: {
        kind: 'forum_report_created',
        ...params,
      },
    });
  }

  async createReportConfirmationNotification(params: any) {
    return this.createForUser({
      userId: params.userId,
      title: 'Report received',
      message: params.message || 'Your report has been received.',
      type: 'success',
      data: {
        kind: 'forum_report_confirmation',
        ...params,
      },
    });
  }

  async createBanNotification(params: any) {
    return this.createForUser({
      userId: params.userId,
      title: 'Forum moderation action',
      message: params.message || 'A moderation action was applied.',
      type: 'warning',
      data: {
        kind: 'forum_user_banned',
        ...params,
      },
    });
  }

  async createBanReceivedNotification(params: any) {
    return this.createForUser({
      userId: params.userId,
      title: 'You were banned from forum',
      message: params.message || 'Your forum access has been restricted.',
      type: 'error',
      data: {
        kind: 'forum_ban_received',
        ...params,
      },
    });
  }

  async createThreadLockedNotification(params: any) {
    const locked = params.isLocked !== false;
    return this.createForUser({
      userId: params.userId,
      title: locked ? 'Thread locked' : 'Thread unlocked',
      message:
        params.message ||
        (locked
          ? `Thread "${params.threadTitle || 'thread'}" has been locked.`
          : `Thread "${params.threadTitle || 'thread'}" has been unlocked.`),
      type: locked ? 'warning' : 'info',
      data: {
        kind: locked ? 'forum_thread_locked' : 'forum_thread_unlocked',
        ...params,
      },
    });
  }

  async createThreadInviteNotification(params: any) {
    return this.createForUser({
      userId: params.userId,
      title: 'Thread invitation',
      message: `${params.inviterUsername || 'Someone'} invited you to join "${params.threadTitle || 'a thread'}"`,
      type: 'info',
      data: {
        kind: 'forum_thread_invite',
        ...params,
      },
    });
  }

  async createThreadJoinRequestNotification(params: any) {
    return this.createForUser({
      userId: params.userId,
      title: 'Join request',
      message: `${params.requesterUsername || 'Someone'} requested to join "${params.threadTitle || 'your community'}"`,
      type: 'info',
      data: {
        kind: 'forum_thread_join_request',
        ...params,
      },
    });
  }

  async createThreadJoinRequestResolvedNotification(params: any) {
    const accepted = params.status === 'accepted';
    return this.createForUser({
      userId: params.userId,
      title: accepted ? 'Join request accepted' : 'Join request declined',
      message:
        params.message ||
        (accepted
          ? `Your request to join "${params.threadTitle || 'the community'}" was accepted.`
          : `Your request to join "${params.threadTitle || 'the community'}" was declined.`),
      type: accepted ? 'success' : 'warning',
      data: {
        kind: accepted ? 'forum_thread_join_request_accepted' : 'forum_thread_join_request_declined',
        ...params,
      },
    });
  }

  async createReactionNotification(params: any) {
    return this.createForUser({
      userId: params.userId,
      title: 'New reaction',
      message: `${params.actorUsername || 'Someone'} reacted to your post.`,
      type: 'info',
      data: {
        kind: 'forum_reaction',
        ...params,
      },
    });
  }

  async createPostAcceptedNotification(params: any) {
    return this.createForUser({
      userId: params.userId,
      title: 'Answer accepted',
      message: params.message || 'Your post was marked as accepted answer.',
      type: 'success',
      data: {
        kind: 'forum_post_accepted',
        ...params,
      },
    });
  }

  async findForUserByTypes(userId: string, types: string[], opts?: { unreadOnly?: boolean; limit?: number; offset?: number }) {
    const q: any = { userId, 'data.kind': { $in: Array.isArray(types) ? types : [] } };
    if (opts?.unreadOnly) q.isRead = false;
    const limit = Math.max(1, Math.min(200, Number(opts?.limit ?? 50)));
    const offset = Math.max(0, Number(opts?.offset ?? 0));
    const total = await this.notificationModel.countDocuments(q);
    const items = await this.notificationModel
      .find(q)
      .sort({ createdAt: -1 })
      .skip(offset)
      .limit(limit)
      .lean();
    return { notifications: items as unknown as Record<string, unknown>[], total };
  }

  async markAsReadByTypes(notificationId: string, userId: string, types: string[]) {
    await this.notificationModel.updateOne(
      { _id: notificationId, userId, 'data.kind': { $in: Array.isArray(types) ? types : [] } },
      { $set: { isRead: true } },
    );
    return { success: true };
  }

  async markAllAsReadByTypes(userId: string, types: string[]) {
    await this.notificationModel.updateMany(
      { userId, isRead: false, 'data.kind': { $in: Array.isArray(types) ? types : [] } },
      { $set: { isRead: true } },
    );
    return { success: true };
  }

  /** Receiver gets an in-app notification when someone gifts them a progress badge. */
  async createBadgeGiftReceivedNotification(params: {
    userId: string;
    senderUsername: string;
    badgeTitle: string;
    badgeKey: string;
    giftId: string;
    explorerUrl?: string | null;
  }) {
    const who = params.senderUsername?.trim() || 'Another player';
    const title = params.badgeTitle?.trim() || 'Badge gift';
    return this.createForUser({
      userId: params.userId,
      title: 'You received a badge gift',
      message: `${who} gifted you “${title}”.`,
      type: 'success',
      data: {
        kind: 'badge_gift_received',
        badgeKey: params.badgeKey,
        badgeTitle: title,
        senderUsername: who,
        giftId: params.giftId,
        explorerUrl: params.explorerUrl ?? null,
      },
    });
  }

  /** Called by n8n (or similar) when Proof-of-Play criteria pass — appears in app notifications. */
  async createProofOfPlayRewardNotification(dto: ProofOfPlayNotificationDto) {
    const title =
      dto.title?.trim() ||
      'Proof of Play — reward unlocked';
    const message =
      dto.message?.trim() ||
      'You met the playtime and forum activity criteria. Check your rewards soon.';

    const fromWebhookBody =
      dto.body &&
      typeof dto.body === 'object' &&
      dto.body !== null &&
      'data' in dto.body &&
      typeof (dto.body as Record<string, unknown>).data === 'object'
        ? (dto.body as Record<string, unknown>).data
        : null;
    const snapshot =
      dto.snapshot && Object.keys(dto.snapshot).length > 0
        ? dto.snapshot
        : fromWebhookBody ?? dto.data ?? null;

    return this.createForUser({
      userId: dto.userId,
      title,
      message,
      type: dto.type ?? 'success',
      data: {
        kind: 'proof_of_play_reward',
        snapshot,
      },
    });
  }
}
