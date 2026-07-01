import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ForumController } from './forum.controller';
import { ForumService } from './forum.service';
import { ForumChatService } from './forum-chat.service';
import { ForumMusicService } from './forum-music.service';
import { ForumManagementService } from './forum-management.service';
import { ForumThreadMongo, ForumThreadSchema } from './schemas/forum-thread.schema';
import { ForumThreadInviteMongo, ForumThreadInviteSchema } from './schemas/forum-thread-invite.schema';
import { ForumPostMongo, ForumPostSchema } from './schemas/forum-post.schema';
import { ForumBanMongo, ForumBanSchema } from './schemas/forum-ban.schema';
import { ForumReportMongo, ForumReportSchema } from './schemas/forum-report.schema';
import { ForumReactionMongo, ForumReactionSchema } from './schemas/forum-reaction.schema';
import { ForumSubscriptionMongo, ForumSubscriptionSchema } from './schemas/forum-subscription.schema';
import { ForumVoteMongo, ForumVoteSchema } from './schemas/forum-vote.schema';
import { ForumCategoryMongo, ForumCategorySchema } from './schemas/forum-category.schema';
import { ForumUserStatsMongo, ForumUserStatsSchema } from './schemas/forum-user-stats.schema';
import { ForumBadgeMongo, ForumBadgeSchema } from './schemas/forum-badge.schema';
import { ForumUserBadgeMongo, ForumUserBadgeSchema } from './schemas/forum-user-badge.schema';
import { ForumBookmarkMongo, ForumBookmarkSchema } from './schemas/forum-bookmark.schema';
import { ForumPollMongo, ForumPollSchema } from './schemas/forum-poll.schema';
import { ForumPollVoteMongo, ForumPollVoteSchema } from './schemas/forum-poll-vote.schema';
import { ForumChannel, ForumChannelSchema } from './schemas/forum-channel.schema';
import { ForumMessage, ForumMessageSchema } from './schemas/forum-message.schema';
import { ForumMusicQueue, ForumMusicQueueSchema } from './schemas/forum-music.schema';
import { Forum, ForumSchema } from './schemas/forum.schema';
import { ForumDmConversation, ForumDmConversationSchema } from './schemas/forum-dm-conversation.schema';
import { ForumDmMessage, ForumDmMessageSchema } from './schemas/forum-dm-message.schema';
import { ForumCallSession, ForumCallSessionSchema } from './schemas/forum-call-session.schema';
import { ForumCallSignal, ForumCallSignalSchema } from './schemas/forum-call-signal.schema';
import { ForumLiveSession, ForumLiveSessionSchema } from './schemas/forum-live-session.schema';
import { ForumVoiceSignal, ForumVoiceSignalSchema } from './schemas/forum-voice-signal.schema';
import { ForumVoiceSignalService } from './forum-voice-signal.service';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CommonModule } from '../common/common.module';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { User, UserSchema } from '../users/entities/user.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { ForumDmService } from './forum-dm.service';
import { ForumCallService } from './forum-call.service';
import { ForumLiveService } from './forum-live.service';
import { ForumVoiceGateway } from './forum-voice.gateway';

@Module({
  imports: [
    CommonModule,
    NotificationsModule,
    ActivityModule,
    MongooseModule.forFeature([
      { name: ForumThreadMongo.name, schema: ForumThreadSchema },
      { name: ForumThreadInviteMongo.name, schema: ForumThreadInviteSchema },
      { name: ForumPostMongo.name, schema: ForumPostSchema },
      { name: ForumBanMongo.name, schema: ForumBanSchema },
      { name: ForumReportMongo.name, schema: ForumReportSchema },
      { name: ForumReactionMongo.name, schema: ForumReactionSchema },
      { name: ForumSubscriptionMongo.name, schema: ForumSubscriptionSchema },
      { name: ForumVoteMongo.name, schema: ForumVoteSchema },
      { name: ForumCategoryMongo.name, schema: ForumCategorySchema },
      { name: ForumUserStatsMongo.name, schema: ForumUserStatsSchema },
      { name: ForumBadgeMongo.name, schema: ForumBadgeSchema },
      { name: ForumUserBadgeMongo.name, schema: ForumUserBadgeSchema },
      { name: ForumBookmarkMongo.name, schema: ForumBookmarkSchema },
      { name: ForumPollMongo.name, schema: ForumPollSchema },
      { name: ForumPollVoteMongo.name, schema: ForumPollVoteSchema },
      { name: ForumChannel.name, schema: ForumChannelSchema },
      { name: ForumMessage.name, schema: ForumMessageSchema },
      { name: ForumMusicQueue.name, schema: ForumMusicQueueSchema },
      { name: Forum.name, schema: ForumSchema },
      { name: ForumDmConversation.name, schema: ForumDmConversationSchema },
      { name: ForumDmMessage.name, schema: ForumDmMessageSchema },
      { name: ForumCallSession.name, schema: ForumCallSessionSchema },
      { name: ForumCallSignal.name, schema: ForumCallSignalSchema },
      { name: ForumLiveSession.name, schema: ForumLiveSessionSchema },
      { name: ForumVoiceSignal.name, schema: ForumVoiceSignalSchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [ForumController],
  providers: [
    ForumService,
    ForumChatService,
    ForumMusicService,
    ForumManagementService,
    ForumDmService,
    ForumCallService,
    ForumLiveService,
    ForumVoiceSignalService,
    ForumVoiceGateway,
    RolesGuard,
    CloudinaryService,
  ],
  exports: [ForumService],
})
export class ForumModule { }

