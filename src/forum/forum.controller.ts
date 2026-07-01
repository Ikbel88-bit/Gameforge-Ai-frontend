import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Logger,
  Param,
  Patch,
  Post,
  Query,
  Res,
  Request,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ForumService } from './forum.service';
import { ForumChatService } from './forum-chat.service';
import { ForumMusicService } from './forum-music.service';
import { ForumManagementService } from './forum-management.service';
import { ForumDmService } from './forum-dm.service';
import { ForumCallService } from './forum-call.service';
import { ForumLiveService } from './forum-live.service';
import { ForumVoiceSignalService } from './forum-voice-signal.service';
import { SendVoiceSignalDto } from './dto/send-voice-signal.dto';
import { PatchVoiceChannelStateDto } from './dto/patch-voice-channel-state.dto';
import { CreateThreadDto } from './dto/create-thread.dto';
import { CreatePostDto } from './dto/create-post.dto';
import { BanUserDto } from './dto/ban-user.dto';
import { CreateMediaPostDto } from './dto/create-media-post.dto';
import { UpdateThreadDto } from './dto/update-thread.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { ResolveReportDto } from './dto/resolve-report.dto';
import { CreateReportDto, REPORT_REASON_MAP } from './dto/create-report.dto';
import { TranslatePostDto } from './dto/translate-post.dto';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { CreatePollDto } from './dto/create-poll.dto';
import { VotePollDto } from './dto/vote-poll.dto';
import { CreateForumDto, UpdateForumDto, AddForumAdminDto, RemoveForumAdminDto, InviteForumUserDto } from './dto/forum-management.dto';
import { CreateCallDto } from './dto/create-call.dto';
import { SendCallSignalDto } from './dto/send-call-signal.dto';
import { CreateLiveDto } from './dto/create-live.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import { User, UserDocument } from '../users/entities/user.entity';
import { RateLimitService } from '../common/services/rate-limit.service';

const { memoryStorage } = require('multer');

@ApiTags('Forum')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('forum')
export class ForumController {
  private readonly logger = new Logger(ForumController.name);
  private warnedStreamingProxyCost = false;

  constructor(
    private readonly forumService: ForumService,
    private readonly forumChatService: ForumChatService,
    private readonly forumMusicService: ForumMusicService,
    private readonly forumManagementService: ForumManagementService,
    private readonly forumDmService: ForumDmService,
    private readonly forumCallService: ForumCallService,
    private readonly forumLiveService: ForumLiveService,
    private readonly forumVoiceSignalService: ForumVoiceSignalService,
    private readonly rateLimitService: RateLimitService,
    @InjectModel(User.name)
    private readonly userModel: Model<UserDocument>,
  ) { }

  private _getRequestUserId(req: any): string {
    return (
      req?.user?.sub?.toString() ||
      req?.user?.userId?.toString() ||
      req?.user?.id?.toString() ||
      ''
    );
  }

  private _getRequestIp(req: any): string {
    if (Array.isArray(req?.ips) && req.ips.length > 0) {
      return String(req.ips[0] || '').trim() || 'unknown';
    }
    return (
      req?.ip?.toString()?.trim() ||
      req?.socket?.remoteAddress?.toString()?.trim() ||
      req?.connection?.remoteAddress?.toString()?.trim() ||
      'unknown'
    );
  }

  private async _requireForumAccess(forumId: string, req: any): Promise<void> {
    const userId = this._getRequestUserId(req);
    if (!userId) {
      throw new ForbiddenException('User not authenticated');
    }
    const permission = await this.forumManagementService.checkUserPermission(forumId, userId);
    if (!permission.canAccess) {
      throw new ForbiddenException('You are not allowed to access this forum');
    }
  }

  // ========== DIRECT MESSAGES (person-to-person) ==========

  @Post('dm/users/:userId')
  @ApiOperation({ summary: 'Get or create a DM conversation with a user' })
  @ApiParam({ name: 'userId', description: 'Other user id' })
  async getOrCreateDmConversation(@Request() req: any, @Param('userId') userId: string) {
    const meId = this._getRequestUserId(req);
    const convo = await this.forumDmService.getOrCreateConversation(meId, userId);
    return { conversationId: (convo as any)._id?.toString(), conversation: convo };
  }

  @Get('dm/conversations')
  @ApiOperation({ summary: 'List my DM conversations' })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'offset', required: false })
  async listMyDmConversations(
    @Request() req: any,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const meId = this._getRequestUserId(req);
    const limitNum = limit ? parseInt(limit, 10) : undefined;
    const offsetNum = offset ? parseInt(offset, 10) : undefined;
    return this.forumDmService.listMyConversations(meId, { limit: limitNum, offset: offsetNum });
  }

  @Get('dm/friends')
  @ApiOperation({ summary: 'Get my direct message friends' })
  async listMyDmFriends(
    @Request() req: any,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const meId = this._getRequestUserId(req);
    const limitNum = limit ? parseInt(limit, 10) : undefined;
    const offsetNum = offset ? parseInt(offset, 10) : undefined;
    return this.forumDmService.listMyFriends(meId, { limit: limitNum, offset: offsetNum });
  }

  @Get('dm/conversations/:conversationId/messages')
  @ApiOperation({ summary: 'List messages in a DM conversation' })
  @ApiParam({ name: 'conversationId', description: 'Conversation id' })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'offset', required: false })
  async listDmMessages(
    @Request() req: any,
    @Param('conversationId') conversationId: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const meId = this._getRequestUserId(req);
    const limitNum = limit ? parseInt(limit, 10) : undefined;
    const offsetNum = offset ? parseInt(offset, 10) : undefined;
    return this.forumDmService.listMessages(meId, conversationId, { limit: limitNum, offset: offsetNum });
  }

  @Post('dm/conversations/:conversationId/messages')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Send a DM message (text or media)',
    description: 'multipart fields: content (optional), and optional media file field named "media".',
  })
  @ApiParam({ name: 'conversationId', description: 'Conversation id' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        content: { type: 'string' },
        type: { type: 'string', enum: ['text', 'image', 'video', 'audio', 'file', 'call'] },
        media: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('media', {
      storage: memoryStorage(),
      limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB
    }),
  )
  async sendDmMessage(
    @Request() req: any,
    @Param('conversationId') conversationId: string,
    @Body() body: any,
    @UploadedFile() file?: any,
  ) {
    const meId = this._getRequestUserId(req);
    return this.forumDmService.sendMessage(
      meId,
      conversationId,
      {
        content: body?.content,
        type: body?.type,
        metadata: body?.metadata,
      },
      file,
    );
  }

  @Post('dm/conversations/:conversationId/messages/:messageId/reactions')
  @ApiOperation({ summary: 'Add or toggle a reaction on a DM message' })
  @ApiParam({ name: 'conversationId', description: 'Conversation id' })
  @ApiParam({ name: 'messageId', description: 'Message id' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        emoji: { type: 'string', description: 'Emoji to react with' },
      },
      required: ['emoji'],
    },
  })
  async addDmMessageReaction(
    @Request() req: any,
    @Param('conversationId') conversationId: string,
    @Param('messageId') messageId: string,
    @Body('emoji') emoji: string,
  ) {
    const meId = this._getRequestUserId(req);
    return this.forumDmService.addReaction(meId, conversationId, messageId, emoji);
  }

  @Post('dm/conversations/:conversationId/messages/:messageId/translate')
  @ApiOperation({ summary: 'Translate a DM message using AI' })
  @ApiParam({ name: 'conversationId', description: 'Conversation id' })
  @ApiParam({ name: 'messageId', description: 'Message id' })
  async translateDmMessage(
    @Request() req: any,
    @Param('conversationId') conversationId: string,
    @Param('messageId') messageId: string,
    @Body() dto: TranslatePostDto,
  ) {
    const meId = this._getRequestUserId(req);
    return this.forumDmService.translateMessage(meId, conversationId, messageId, dto.targetLanguage);
  }

  // ========== CALLS (WebRTC signaling over HTTP polling) ==========

  @Post('calls')
  @ApiOperation({ summary: 'Create a call (voice/video) to another user' })
  @ApiBody({ type: CreateCallDto })
  async createCall(@Request() req: any, @Body() dto: CreateCallDto) {
    const meId = this._getRequestUserId(req);
    return this.forumCallService.createCall(meId, dto.calleeId, dto.callType ?? 'voice');
  }

  @Post('calls/:callId/signals')
  @ApiOperation({ summary: 'Send a WebRTC signal event (offer/answer/ice/accept/reject/hangup)' })
  @ApiParam({ name: 'callId', description: 'Call id' })
  @ApiBody({ type: SendCallSignalDto })
  async sendCallSignal(@Request() req: any, @Param('callId') callId: string, @Body() dto: SendCallSignalDto) {
    const meId = this._getRequestUserId(req);
    return this.forumCallService.sendSignal(callId, meId, { type: dto.type, payload: dto.payload });
  }

  @Get('calls/:callId/events')
  @ApiOperation({ summary: 'Poll call events for current user' })
  @ApiParam({ name: 'callId', description: 'Call id' })
  @ApiQuery({ name: 'since', required: false, description: 'ISO date string; returns events created after this timestamp' })
  @ApiQuery({ name: 'limit', required: false })
  async pollCallEvents(
    @Request() req: any,
    @Param('callId') callId: string,
    @Query('since') since?: string,
    @Query('limit') limit?: string,
  ) {
    const meId = this._getRequestUserId(req);
    const limitNum = limit ? parseInt(limit, 10) : undefined;
    return this.forumCallService.listEvents(callId, meId, { since, limit: limitNum });
  }

  // ========== LIVE / STREAMING (session metadata + presence) ==========

  @Post('live')
  @ApiOperation({ summary: 'Create a live session (streaming)' })
  @ApiBody({ type: CreateLiveDto })
  async createLive(@Request() req: any, @Body() dto: CreateLiveDto) {
    const meId = this._getRequestUserId(req);
    return this.forumLiveService.createLive(meId, dto);
  }

  @Get('live')
  @ApiOperation({ summary: 'List live sessions' })
  @ApiQuery({ name: 'forumId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: ['scheduled', 'live', 'ended'] })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'offset', required: false })
  async listLives(
    @Query('forumId') forumId?: string,
    @Query('status') status?: 'scheduled' | 'live' | 'ended',
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const limitNum = limit ? parseInt(limit, 10) : undefined;
    const offsetNum = offset ? parseInt(offset, 10) : undefined;
    return this.forumLiveService.listLives({ forumId, status, limit: limitNum, offset: offsetNum });
  }

  @Get('live/:liveId')
  @ApiOperation({ summary: 'Get a live session details' })
  @ApiParam({ name: 'liveId' })
  async getLive(@Param('liveId') liveId: string) {
    return this.forumLiveService.getLive(liveId);
  }

  @Post('live/:liveId/start')
  @ApiOperation({ summary: 'Start a live session (host only)' })
  async startLive(@Request() req: any, @Param('liveId') liveId: string) {
    const meId = this._getRequestUserId(req);
    return this.forumLiveService.startLive(liveId, meId);
  }

  @Post('live/:liveId/end')
  @ApiOperation({ summary: 'End a live session (host only)' })
  async endLive(@Request() req: any, @Param('liveId') liveId: string) {
    const meId = this._getRequestUserId(req);
    return this.forumLiveService.endLive(liveId, meId);
  }

  @Post('live/:liveId/join')
  @ApiOperation({ summary: 'Join a live session (presence)' })
  async joinLive(@Request() req: any, @Param('liveId') liveId: string) {
    const meId = this._getRequestUserId(req);
    return this.forumLiveService.joinLive(liveId, meId);
  }

  @Post('live/:liveId/leave')
  @ApiOperation({ summary: 'Leave a live session (presence)' })
  async leaveLive(@Request() req: any, @Param('liveId') liveId: string) {
    const meId = this._getRequestUserId(req);
    return this.forumLiveService.leaveLive(liveId, meId);
  }

  // Forum Management Endpoints
  @Post()
  @ApiOperation({
    summary: 'Create a new forum',
    description: 'Creates a new forum where the authenticated user becomes the owner'
  })
  @ApiResponse({ status: 201, description: 'Forum created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request' })
  async createForum(@Body() createForumDto: CreateForumDto, @Request() req: any) {
    const meId = this._getRequestUserId(req);
    if (!meId) {
      throw new ForbiddenException('User not authenticated');
    }
    return this.forumManagementService.createForum(meId, createForumDto);
  }

  @Get()
  @ApiOperation({
    summary: 'Get user\'s forums',
    description: 'Returns all forums where the authenticated user is owner or admin'
  })
  @ApiResponse({ status: 200, description: 'Forums retrieved successfully' })
  async getUserForums(@Request() req: any) {
    const meId = this._getRequestUserId(req);
    if (!meId) {
      throw new ForbiddenException('User not authenticated');
    }
    return this.forumManagementService.getUserForums(meId);
  }

  @Get('public')
  @ApiOperation({
    summary: 'Get public forums',
    description: 'Returns all public forums available to join'
  })
  @ApiResponse({ status: 200, description: 'Public forums retrieved successfully' })
  async getPublicForums() {
    return this.forumManagementService.getPublicForums();
  }

  @Get('users/search')
  @ApiOperation({
    summary: 'Search users by username',
    description: 'Search for users to invite by their username'
  })
  @ApiQuery({ name: 'query', description: 'Partial username to search' })
  async searchUsers(
    @Query('query') query?: string,
    @Query('q') q?: string,
    @Query('limit') limit?: string,
  ) {
    const rawQuery = (query ?? q)?.toString().trim();
    const limitNum = limit ? Math.min(Math.max(parseInt(limit, 10) || 0, 1), 50) : 50;
    const regex = rawQuery ? new RegExp(rawQuery, 'i') : /.*/;
    const users = await this.userModel
      .find({ username: regex })
      .select('_id username avatar role')
      .limit(limitNum)
      .lean()
      .exec();

    return {
      users: users.map((u: any) => ({
        userId: u._id?.toString(),
        username: u.username,
        avatar: u.avatar,
        role: u.role ?? 'user',
      })),
    };
  }

  // ========== THREAD INVITES (Discord-like) ==========

  @Post('threads/:id/invite')
  @ApiOperation({ summary: 'Invite a user to a thread/server' })
  @ApiParam({ name: 'id', description: 'Thread id' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        userId: { type: 'string', description: 'User ID to invite' },
      },
      required: ['userId'],
    },
  })
  async inviteUserToThread(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: { userId?: string },
  ) {
    const meId = this._getRequestUserId(req);
    if (!meId) throw new ForbiddenException('User not authenticated');
    const inviteeId = body?.userId?.toString()?.trim();
    if (!inviteeId) throw new BadRequestException('userId is required');
    return this.forumService.inviteUserToThread({ threadId: id, inviterId: meId, inviteeId });
  }

  @Post('threads/:id/join-request')
  @ApiOperation({ summary: 'Request to join a thread/community' })
  @ApiParam({ name: 'id', description: 'Thread id' })
  async requestJoinThread(@Request() req: any, @Param('id') id: string) {
    const meId = this._getRequestUserId(req);
    if (!meId) throw new ForbiddenException('User not authenticated');
    return this.forumService.requestJoinThread({ threadId: id, requesterId: meId });
  }

  @Get('threads/:id/members')
  @ApiOperation({ summary: 'List members of a thread/server' })
  @ApiParam({ name: 'id', description: 'Thread id' })
  async listThreadMembers(@Param('id') id: string) {
    return this.forumService.listThreadMembers(id);
  }

  @Get('thread-invites')
  @ApiOperation({ summary: 'List my thread invitations' })
  @ApiQuery({ name: 'status', required: false, enum: ['pending', 'accepted', 'declined'] })
  async listMyThreadInvites(@Request() req: any, @Query('status') status?: 'pending' | 'accepted' | 'declined') {
    const meId = this._getRequestUserId(req);
    if (!meId) throw new ForbiddenException('User not authenticated');
    return this.forumService.listMyThreadInvites(meId, { status });
  }

  @Get('thread-join-requests')
  @ApiOperation({ summary: 'List join requests received for my communities' })
  @ApiQuery({ name: 'status', required: false, enum: ['pending', 'accepted', 'declined'] })
  async listOwnerThreadJoinRequests(@Request() req: any, @Query('status') status?: 'pending' | 'accepted' | 'declined') {
    const meId = this._getRequestUserId(req);
    if (!meId) throw new ForbiddenException('User not authenticated');
    return this.forumService.listOwnerThreadJoinRequests(meId, { status });
  }

  @Post('thread-invites/:inviteId/accept')
  @ApiOperation({ summary: 'Accept a thread invitation' })
  @ApiParam({ name: 'inviteId', description: 'Invite id' })
  async acceptThreadInvite(@Request() req: any, @Param('inviteId') inviteId: string) {
    const meId = this._getRequestUserId(req);
    if (!meId) throw new ForbiddenException('User not authenticated');
    return this.forumService.respondToThreadInvite({ inviteId, userId: meId, action: 'accept' });
  }

  @Post('thread-invites/:inviteId/decline')
  @ApiOperation({ summary: 'Decline a thread invitation' })
  @ApiParam({ name: 'inviteId', description: 'Invite id' })
  async declineThreadInvite(@Request() req: any, @Param('inviteId') inviteId: string) {
    const meId = this._getRequestUserId(req);
    if (!meId) throw new ForbiddenException('User not authenticated');
    return this.forumService.respondToThreadInvite({ inviteId, userId: meId, action: 'decline' });
  }

  @Post('thread-join-requests/:requestId/accept')
  @ApiOperation({ summary: 'Accept a join request for my community' })
  async acceptThreadJoinRequest(@Request() req: any, @Param('requestId') requestId: string) {
    const meId = this._getRequestUserId(req);
    if (!meId) throw new ForbiddenException('User not authenticated');
    return this.forumService.respondToThreadJoinRequest({ requestId, ownerId: meId, action: 'accept' });
  }

  @Post('thread-join-requests/:requestId/decline')
  @ApiOperation({ summary: 'Decline a join request for my community' })
  async declineThreadJoinRequest(@Request() req: any, @Param('requestId') requestId: string) {
    const meId = this._getRequestUserId(req);
    if (!meId) throw new ForbiddenException('User not authenticated');
    return this.forumService.respondToThreadJoinRequest({ requestId, ownerId: meId, action: 'decline' });
  }

  @Get(':forumId/members')
  @ApiOperation({
    summary: 'Get forum members',
    description: 'Returns the member list of a forum'
  })
  @ApiParam({ name: 'forumId', description: 'The ID of the forum' })
  async getForumMembers(@Param('forumId') forumId: string, @Request() req: any) {
    await this._requireForumAccess(forumId, req);
    const memberIds = await this.forumManagementService.listForumMembers(forumId);
    const users = await this.userModel
      .find({ _id: { $in: memberIds } })
      .select('_id username avatar role')
      .lean()
      .exec();

    return {
      members: users.map((u: any) => ({
        userId: u._id?.toString(),
        username: u.username,
        avatar: u.avatar,
        role: u.role,
      })),
    };
  }

  @Post(':forumId/invite')
  @ApiOperation({
    summary: 'Invite a user to the forum',
    description: 'Invite an existing user to join a forum by userId'
  })
  @ApiParam({ name: 'forumId', description: 'The ID of the forum' })
  async inviteForumUser(
    @Param('forumId') forumId: string,
    @Body() dto: InviteForumUserDto,
    @Request() req: any,
  ) {
    await this._requireForumAccess(forumId, req);
    return this.forumManagementService.inviteUserToForum(forumId, this._getRequestUserId(req), dto.userId);
  }

  @Patch(':forumId')
  @ApiOperation({
    summary: 'Update forum',
    description: 'Updates forum information (owner or admin only)'
  })
  @ApiParam({ name: 'forumId', description: 'The ID of the forum' })
  @ApiResponse({ status: 200, description: 'Forum updated successfully' })
  @ApiResponse({ status: 403, description: 'Forbidden - not owner or admin' })
  @ApiResponse({ status: 404, description: 'Forum not found' })
  async updateForum(@Param('forumId') forumId: string, @Body() updateForumDto: UpdateForumDto, @Request() req: any) {
    const meId = this._getRequestUserId(req);
    if (!meId) throw new ForbiddenException('User not authenticated');
    return this.forumManagementService.updateForum(forumId, meId, updateForumDto);
  }

  @Delete(':forumId')
  @ApiOperation({
    summary: 'Delete forum',
    description: 'Deletes a forum (owner only)'
  })
  @ApiParam({ name: 'forumId', description: 'The ID of the forum' })
  @ApiResponse({ status: 200, description: 'Forum deleted successfully' })
  @ApiResponse({ status: 403, description: 'Forbidden - not owner' })
  @ApiResponse({ status: 404, description: 'Forum not found' })
  async deleteForum(@Param('forumId') forumId: string, @Request() req: any) {
    const meId = this._getRequestUserId(req);
    if (!meId) throw new ForbiddenException('User not authenticated');
    return this.forumManagementService.deleteForum(forumId, meId);
  }

  @Post(':forumId/admins')
  @ApiOperation({
    summary: 'Add forum admin',
    description: 'Adds a user as admin to the forum (owner only)'
  })
  @ApiParam({ name: 'forumId', description: 'The ID of the forum' })
  @ApiResponse({ status: 200, description: 'Admin added successfully' })
  @ApiResponse({ status: 403, description: 'Forbidden - not owner' })
  @ApiResponse({ status: 404, description: 'Forum or user not found' })
  async addForumAdmin(@Param('forumId') forumId: string, @Body() addAdminDto: AddForumAdminDto, @Request() req: any) {
    const meId = this._getRequestUserId(req);
    if (!meId) throw new ForbiddenException('User not authenticated');
    return this.forumManagementService.addAdmin(forumId, meId, addAdminDto.userId);
  }

  @Delete(':forumId/admins/:userId')
  @ApiOperation({
    summary: 'Remove forum admin',
    description: 'Removes a user from forum admins (owner only)'
  })
  @ApiParam({ name: 'forumId', description: 'The ID of the forum' })
  @ApiParam({ name: 'userId', description: 'The ID of the user to remove' })
  @ApiResponse({ status: 200, description: 'Admin removed successfully' })
  @ApiResponse({ status: 403, description: 'Forbidden - not owner' })
  @ApiResponse({ status: 404, description: 'Forum or user not found' })
  async removeForumAdmin(@Param('forumId') forumId: string, @Param('userId') userId: string, @Request() req: any) {
    const meId = this._getRequestUserId(req);
    if (!meId) throw new ForbiddenException('User not authenticated');
    return this.forumManagementService.removeAdmin(forumId, meId, userId);
  }

  @Post('threads')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Create a new thread/server',
    description: 'Simple creation: required name + optional photo. A default room "general" is created automatically.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Thread/server name' },
        photo: { type: 'string', format: 'binary', description: 'Optional thread photo' },
      },
      required: ['name'],
    },
  })
  @ApiResponse({ status: 201, description: 'Thread created with default room' })
  @UseInterceptors(
    FileInterceptor('photo', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
      fileFilter: (_req, file, cb) => {
        if (!file) return cb(null, true);
        if (!file.mimetype?.startsWith('image/')) {
          return cb(new BadRequestException('Only image files are allowed for photo'), false);
        }
        cb(null, true);
      },
    }),
  )
  async createThread(
    @Request() req: any,
    @Body() body: { name?: string },
    @UploadedFile() file?: any,
  ) {
    const meId = this._getRequestUserId(req);
    if (!meId) {
      throw new ForbiddenException('User not authenticated');
    }
    const name = body?.name?.trim();
    if (!name) {
      throw new BadRequestException('name is required');
    }
    const thread = await this.forumService.createThread(meId, { name }, file);
    const threadId = (thread as any)._id?.toString();
    const defaultRoom = await this.forumChatService.ensureDefaultThreadRoom(threadId, meId);
    return {
      threadId,
      thread,
      defaultRoomId: (defaultRoom as any)._id?.toString(),
      defaultRoom,
    };
  }

  @Post('announcements')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Create an announcement (developer/admin only)',
    description: 'Texte seul ou avec image/vidéo. Envoi en formulaire multipart: title, content, optionnel description, gameId, tags, et optionnel media (fichier image ou vidéo).',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        content: { type: 'string' },
        description: { type: 'string' },
        gameId: { type: 'string' },
        tags: { type: 'string', description: 'Tags séparés par des virgules' },
        media: { type: 'string', format: 'binary', description: 'Image ou vidéo optionnelle' },
      },
      required: ['title', 'content'],
    },
  })
  @ApiResponse({ status: 201, description: 'Announcement thread created' })
  @UseInterceptors(
    FileInterceptor('media', {
      storage: memoryStorage(),
      limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
      fileFilter: (_req, file, cb) => {
        if (!file) return cb(null, true);
        if (!file.mimetype?.startsWith('image/') && !file.mimetype?.startsWith('video/')) {
          return cb(new BadRequestException('Only image or video files are allowed'), false);
        }
        cb(null, true);
      },
    }),
  )
  async createAnnouncementThread(
    @Request() req: { user: { sub: string } },
    @Body() body: { title?: string; content?: string; description?: string; gameId?: string; tags?: string },
    @UploadedFile() file?: any,
  ) {
    const title = body?.title?.trim();
    const content = body?.content?.trim();
    if (!title || !content) {
      throw new BadRequestException('title and content are required');
    }
    const tags = body.tags
      ? body.tags.split(',').map((t) => t.trim()).filter(Boolean)
      : undefined;
    const dto = {
      title,
      content,
      description: body.description?.trim() || undefined,
      gameId: body.gameId?.trim() || undefined,
      tags,
    };
    const { thread, firstPost } = await this.forumService.createAnnouncementWithOptionalMedia(
      req.user.sub,
      dto,
      file,
    );
    return {
      threadId: (thread as any)._id?.toString(),
      firstPostId: (firstPost as any)._id?.toString(),
      thread,
      firstPost,
    };
  }

  @Get('threads')
  @ApiOperation({
    summary: 'List forum threads with metadata',
    description: 'Returns threads with postCount, lastPostAt, lastPostBy, author usernames. Pagination: limit (default 20, max 100), offset (default 0). Use createdBy to filter by thread creator.',
  })
  @ApiQuery({ name: 'gameId', required: false, description: 'Filter by related game project id' })
  @ApiQuery({ name: 'tag', required: false, description: 'Filter by tag' })
  @ApiQuery({ name: 'createdBy', required: false, description: 'Filter by creator user id (only threads created by this user)' })
  @ApiQuery({ name: 'q', required: false, description: 'Search communities by title or description' })
  @ApiQuery({ name: 'sort', required: false, enum: ['newest', 'mostActive', 'popular'], description: 'Sort order' })
  @ApiQuery({ name: 'limit', required: false, description: 'Page size (default 20, max 100)' })
  @ApiQuery({ name: 'offset', required: false, description: 'Skip N threads' })
  async listThreads(
    @Request() req: any,
    @Query('gameId') gameId?: string,
    @Query('tag') tag?: string,
    @Query('createdBy') createdBy?: string,
    @Query('q') q?: string,
    @Query('memberOf') memberOf?: string,
    @Query('sort') sort?: 'newest' | 'mostActive' | 'popular',
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const limitNum = limit ? parseInt(limit, 10) : undefined;
    const offsetNum = offset ? parseInt(offset, 10) : undefined;
    const meId = this._getRequestUserId(req);
    const memberUserId = (memberOf ?? '').trim().toLowerCase() === 'me' ? meId : undefined;
    return this.forumService.listThreads({
      gameId,
      tag,
      createdBy,
      query: q,
      memberUserId,
      sort,
      limit: limitNum,
      offset: offsetNum,
    });
  }

  @Get('search')
  @ApiOperation({ summary: 'Full-text search in threads and posts' })
  @ApiQuery({ name: 'q', required: true, description: 'Search query' })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'offset', required: false })
  async search(
    @Query('q') q: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const limitNum = limit ? parseInt(limit, 10) : undefined;
    const offsetNum = offset ? parseInt(offset, 10) : undefined;
    return this.forumService.searchForum(q, { limit: limitNum, offset: offsetNum });
  }

  @Get('threads/similar')
  @ApiOperation({ summary: 'Find threads similar to given title/description (Gemini)' })
  @ApiQuery({ name: 'title', required: true })
  @ApiQuery({ name: 'description', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async similarThreads(
    @Query('title') title: string,
    @Query('description') description?: string,
    @Query('limit') limit?: string,
  ) {
    const limitNum = limit ? parseInt(limit, 10) : 10;
    return this.forumService.findSimilarThreads(title, description, limitNum);
  }

  @Get('threads/:id/subscribers')
  @ApiOperation({
    summary: 'List thread subscribers',
    description: 'Returns the list of users subscribed to the thread (userId, username, avatar, subscribedAt). Must be defined before threads/:id to ensure correct routing.',
  })
  @ApiParam({ name: 'id', description: 'Thread id' })
  @ApiResponse({
    status: 200,
    description: 'List of subscribers',
    schema: {
      type: 'object',
      properties: {
        subscribers: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              userId: { type: 'string' },
              username: { type: 'string' },
              avatar: { type: 'string' },
              subscribedAt: { type: 'string', format: 'date-time' },
            },
          },
        },
      },
    },
  })
  async getThreadSubscribers(@Param('id') id: string) {
    return this.forumService.getThreadSubscribers(id);
  }

  @Get('threads/:id')
  @ApiOperation({
    summary: 'Get thread details with posts and author info',
    description:
      'Returns thread with createdBy, createdByUsername, createdByAvatar, createdByRole. Each post includes authorId (use for profile link), authorUsername, authorAvatar, authorRole (user/devl/admin for badge). Profile URL: GET /forum/users/:authorId/profile. Pagination: limit (default 50), offset.',
  })
  @ApiParam({ name: 'id', description: 'Thread id' })
  @ApiQuery({ name: 'limit', required: false, description: 'Max posts per page (default 50)' })
  @ApiQuery({ name: 'offset', required: false, description: 'Skip N posts' })
  async getThread(
    @Param('id') id: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @Query('roomId') roomId?: string,
  ) {
    const limitNum = limit ? parseInt(limit, 10) : undefined;
    const offsetNum = offset ? parseInt(offset, 10) : undefined;
    return this.forumService.getThreadDetails(id, { limit: limitNum, offset: offsetNum, roomId });
  }

  @Post('threads/:id/rooms')
  @ApiOperation({ summary: 'Create a room inside a thread/server' })
  @ApiParam({ name: 'id', description: 'Thread id' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Room name' },
        description: { type: 'string', description: 'Optional room description' },
      },
      required: ['name'],
    },
  })
  async createThreadRoom(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: { name?: string; type?: 'text' | 'voice'; description?: string },
  ) {
    const meId = this._getRequestUserId(req);
    if (!meId) throw new ForbiddenException('User not authenticated');
    const name = body?.name?.trim();
    if (!name) throw new BadRequestException('name is required');
    await this.forumService.getThreadDetails(id, { limit: 1, offset: 0 });
    const room = await this.forumChatService.createThreadRoom(id, meId, {
      name,
      type: body?.type,
      description: body?.description?.trim() || undefined,
    });
    return { roomId: (room as any)._id?.toString(), room };
  }

  @Get('threads/:id/rooms')
  @ApiOperation({ summary: 'List rooms inside a thread/server' })
  @ApiParam({ name: 'id', description: 'Thread id' })
  async listThreadRooms(@Param('id') id: string) {
    await this.forumService.getThreadDetails(id, { limit: 1, offset: 0 });
    const rooms = await this.forumChatService.getThreadRooms(id);
    return {
      rooms: rooms.map((r: any) => ({
        ...r,
        id: r._id?.toString(),
      })),
    };
  }

  @Post('threads/:id/rooms/:roomId/bot-message')
  @ApiOperation({ summary: 'Post a bot message in a thread room' })
  @ApiParam({ name: 'id', description: 'Thread id' })
  @ApiParam({ name: 'roomId', description: 'Room id' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        botName: { type: 'string' },
        content: { type: 'string' },
      },
      required: ['content'],
    },
  })
  async postBotMessage(
    @Request() req: any,
    @Param('id') id: string,
    @Param('roomId') roomId: string,
    @Body() body: { botName?: string; content: string },
  ) {
    const meId = this._getRequestUserId(req);
    if (!meId) throw new ForbiddenException('User not authenticated');
    const post = await this.forumService.createBotMessage({
      threadId: id,
      roomId,
      userId: meId,
      botName: body?.botName,
      content: body?.content ?? '',
    });
    return { postId: post.id, post };
  }

  // ========== THREAD VOICE ROOMS (reuses channel voice endpoints) ==========

  @Post('threads/:id/rooms/:roomId/voice/join')
  @ApiOperation({ summary: 'Join a voice room inside a thread/server' })
  @ApiParam({ name: 'id', description: 'Thread id' })
  @ApiParam({ name: 'roomId', description: 'Room id (voice)' })
  async joinThreadVoiceRoom(
    @Request() req: any,
    @Param('id') id: string,
    @Param('roomId') roomId: string,
  ) {
    const meId = this._getRequestUserId(req);
    if (!meId) throw new ForbiddenException('User not authenticated');
    // voice rooms are stored as channels with forumId=threadId
    const channel = await this.forumChatService.joinVoiceChannel(id, roomId, meId);
    return { channel };
  }

  @Post('threads/:id/rooms/:roomId/voice/leave')
  @ApiOperation({ summary: 'Leave a voice room inside a thread/server' })
  async leaveThreadVoiceRoom(
    @Request() req: any,
    @Param('id') id: string,
    @Param('roomId') roomId: string,
  ) {
    const meId = this._getRequestUserId(req);
    if (!meId) throw new ForbiddenException('User not authenticated');
    const channel = await this.forumChatService.leaveVoiceChannel(id, roomId, meId);
    return { channel };
  }

  @Get('threads/:id/rooms/:roomId/voice/participants')
  @ApiOperation({ summary: 'List participants in a thread voice room' })
  async listThreadVoiceParticipants(
    @Request() req: any,
    @Param('id') id: string,
    @Param('roomId') roomId: string,
  ) {
    const meId = this._getRequestUserId(req);
    if (!meId) throw new ForbiddenException('User not authenticated');
    await this._requireForumAccess(id, req);
    const { participants, voiceStates } = await this.forumChatService.getVoiceChannelParticipantsWithStates(id, roomId);
    return { participants, voiceStates };
  }

  @Post('threads/:id/rooms/:roomId/voice/signal')
  @ApiOperation({ summary: 'Send signaling event for a thread voice room' })
  async sendThreadVoiceSignal(
    @Request() req: any,
    @Param('id') id: string,
    @Param('roomId') roomId: string,
    @Body() dto: SendVoiceSignalDto,
  ) {
    const userId = this._getRequestUserId(req);
    if (!userId) throw new ForbiddenException('User not authenticated');
    await this._requireForumAccess(id, req);
    return this.forumVoiceSignalService.sendSignal(id, roomId, userId, {
      type: dto.type,
      toUserId: dto.toUserId,
      payload: dto.payload,
    });
  }

  @Get('threads/:id/rooms/:roomId/voice/signals')
  @ApiOperation({ summary: 'Poll signaling events for a thread voice room' })
  @ApiQuery({ name: 'since', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async pollThreadVoiceSignals(
    @Request() req: any,
    @Param('id') id: string,
    @Param('roomId') roomId: string,
    @Query('since') since?: string,
    @Query('limit') limit?: string,
  ) {
    const userId = this._getRequestUserId(req);
    if (!userId) throw new ForbiddenException('User not authenticated');
    await this._requireForumAccess(id, req);
    const limitNum = limit ? parseInt(limit, 10) : undefined;
    return this.forumVoiceSignalService.listSignals(id, roomId, userId, {
      since: since?.trim(),
      limit: limitNum,
    });
  }

  @Get('threads/:id/posts')
  @ApiOperation({
    summary: 'Get all posts in a thread (full history)',
    description:
      'Returns the complete list of posts. Each post includes authorId (link to profile), authorUsername, authorAvatar, authorRole (user/devl/admin). Use authorId with GET /forum/users/:authorId/profile for Discord-style clickable author. Without limit/offset returns all posts (up to 2000).',
  })
  @ApiParam({ name: 'id', description: 'Thread id' })
  @ApiQuery({ name: 'limit', required: false, description: 'If set, paginate with this page size' })
  @ApiQuery({ name: 'offset', required: false, description: 'If paginating, skip N posts' })
  @ApiResponse({ status: 200, description: 'List of posts with total count; each post has authorId, authorUsername, authorAvatar, authorRole' })
  async getThreadPosts(
    @Param('id') id: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @Query('roomId') roomId?: string,
  ) {
    const limitNum = limit ? parseInt(limit, 10) : undefined;
    const offsetNum = offset ? parseInt(offset, 10) : undefined;
    return this.forumService.getThreadPosts(id, { limit: limitNum, offset: offsetNum, roomId });
  }

  @Post('threads/:id/polls')
  @ApiOperation({
    summary: 'Create a poll in a thread (sondage type Messenger)',
    description: 'Crée un sondage avec une question et des choix. Les users et devs pourront voter et voir la liste des participants par option.',
  })
  @ApiParam({ name: 'id', description: 'Thread id' })
  @ApiBody({ type: CreatePollDto })
  @ApiResponse({ status: 201, description: 'Poll created' })
  async createPoll(
    @Request() req: { user: { sub: string } },
    @Param('id') id: string,
    @Body() dto: CreatePollDto,
  ) {
    const poll = await this.forumService.createPoll(id, req.user.sub, dto, dto.postId);
    return { pollId: poll.id, poll };
  }

  @Get('threads/:id/polls')
  @ApiOperation({
    summary: 'List polls in a thread',
    description: 'Liste des sondages du thread avec nombre de participants et comptage par choix.',
  })
  @ApiParam({ name: 'id', description: 'Thread id' })
  @ApiResponse({ status: 200, description: 'List of polls with summary' })
  async getThreadPolls(@Param('id') id: string) {
    return this.forumService.getPollsForThread(id);
  }

  @Post('polls/:pollId/vote')
  @ApiOperation({
    summary: 'Vote on a poll',
    description: 'Choisir une option du sondage. Un seul vote par user (ré-voter change le choix).',
  })
  @ApiParam({ name: 'pollId', description: 'Poll id' })
  @ApiBody({ type: VotePollDto })
  @ApiResponse({ status: 200, description: 'Vote recorded' })
  async votePoll(
    @Request() req: { user: { sub: string } },
    @Param('pollId') pollId: string,
    @Body() dto: VotePollDto,
  ) {
    await this.rateLimitService.check(req.user.sub, 'poll-vote', 30, 60, this._getRequestIp(req));
    await this.forumService.votePoll(pollId, req.user.sub, dto.choiceIndex);
    return { success: true };
  }

  @Get('polls/:pollId/results')
  @ApiOperation({
    summary: 'Get poll results with list of participants',
    description: 'Résultats du sondage: comptage par choix et liste des personnes qui ont voté pour chaque option (comme Messenger).',
  })
  @ApiParam({ name: 'pollId', description: 'Poll id' })
  @ApiResponse({ status: 200, description: 'Poll results with voters per choice' })
  async getPollResults(@Param('pollId') pollId: string, @Request() req: { user: { sub?: string } }) {
    return this.forumService.getPollResults(pollId, req.user?.sub);
  }

  @Patch('threads/:id')
  @ApiOperation({ summary: 'Update thread (author or dev/admin)' })
  @ApiParam({ name: 'id', description: 'Thread id' })
  async updateThread(
    @Request() req: { user: { sub: string; role: string } },
    @Param('id') id: string,
    @Body() dto: UpdateThreadDto,
  ) {
    const isDevOrAdmin = req.user.role === 'devl' || req.user.role === 'admin';
    return this.forumService.updateThread(id, req.user.sub, dto, isDevOrAdmin);
  }

  @Post('threads/:id/pin')
  @ApiOperation({ summary: 'Pin thread at top of list (thread owner or dev/admin)' })
  @ApiParam({ name: 'id', description: 'Thread id' })
  async pinThread(
    @Request() req: { user: { sub: string; role: string } },
    @Param('id') id: string,
  ) {
    const isDevOrAdmin = req.user.role === 'devl' || req.user.role === 'admin';
    await this.forumService.pinThread(id, req.user.sub, isDevOrAdmin);
    return { success: true };
  }

  @Post('threads/:id/unpin')
  @ApiOperation({ summary: 'Unpin thread (thread owner or dev/admin)' })
  @ApiParam({ name: 'id', description: 'Thread id' })
  async unpinThread(
    @Request() req: { user: { sub: string; role: string } },
    @Param('id') id: string,
  ) {
    const isDevOrAdmin = req.user.role === 'devl' || req.user.role === 'admin';
    await this.forumService.unpinThread(id, req.user.sub, isDevOrAdmin);
    return { success: true };
  }

  @Post('threads/:id/subscribe')
  @ApiOperation({ summary: 'Subscribe to thread (get notifications on new replies)' })
  @ApiParam({ name: 'id', description: 'Thread id' })
  async subscribeToThread(@Request() req: { user: { sub: string } }, @Param('id') id: string) {
    await this.forumService.subscribeToThread(id, req.user.sub);
    return { success: true };
  }

  @Delete('threads/:id/subscribe')
  @ApiOperation({ summary: 'Unsubscribe from thread' })
  @ApiParam({ name: 'id', description: 'Thread id' })
  async unsubscribeFromThread(@Request() req: { user: { sub: string } }, @Param('id') id: string) {
    await this.forumService.unsubscribeFromThread(id, req.user.sub);
    return { success: true };
  }

  @Get('subscriptions')
  @ApiOperation({ summary: 'List my thread subscriptions (favoris)' })
  @ApiQuery({ name: 'limit', required: false })
  @ApiQuery({ name: 'offset', required: false })
  async listMySubscriptions(
    @Request() req: { user: { sub: string } },
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const limitNum = limit ? parseInt(limit, 10) : undefined;
    const offsetNum = offset ? parseInt(offset, 10) : undefined;
    return this.forumService.getMySubscriptions(req.user.sub, { limit: limitNum, offset: offsetNum });
  }

  @Post('threads/:id/posts')
  @ApiOperation({
    summary: 'Add a text post to a thread',
    description: 'Réponse inclut le nom et la photo de profil de l’auteur (authorUsername, authorAvatar). Utiliser @nom_user dans le texte envoie une notification au user mentionné (comme Facebook).',
  })
  @ApiParam({ name: 'id', description: 'Thread id' })
  async addPost(
    @Request() req: { user: { sub: string; role: string } },
    @Param('id') id: string,
    @Body() dto: CreatePostDto,
    @Query('roomId') roomId?: string,
  ) {
    const post = await this.forumService.addPostToThread(req.user.sub, id, dto, roomId);
    return { postId: post.id, post };
  }

  @Post('threads/:id/posts/media')
  @ApiOperation({
    summary: 'Add a post with media (image, video, audio, or file) to a thread',
    description: 'Comme le post texte: uniquement l’id du thread (URL) et le fichier media. Envoi en formulaire: media (obligatoire), content (optionnel). Pas de post parent ni citation. L’IA Gemini analyse image/video/audio, mais les fichiers génériques sont acceptés sans analyse IA. Les @nom_user dans le texte déclenchent une notification.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiParam({ name: 'id', description: 'Thread id' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        media: { type: 'string', format: 'binary', description: 'Fichier image, vidéo, audio ou fichier générique (obligatoire)' },
        content: { type: 'string', description: 'Texte optionnel du post' },
      },
      required: ['media'],
    },
  })
  @UseInterceptors(
    FileInterceptor('media', {
      storage: memoryStorage(),
      limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
      fileFilter: (_req, file, cb) => {
        if (!file) return cb(null, true);
        const ok =
          file.mimetype?.startsWith('image/') ||
          file.mimetype?.startsWith('video/') ||
          file.mimetype?.startsWith('audio/') ||
          file.mimetype === 'application/pdf' ||
          file.mimetype?.startsWith('text/') ||
          file.mimetype?.includes('word') ||
          file.mimetype?.includes('excel') ||
          file.mimetype?.includes('powerpoint') ||
          file.mimetype?.includes('zip') ||
          file.mimetype?.includes('json') ||
          file.mimetype === 'application/octet-stream';
        if (!ok) {
          return cb(new BadRequestException('Unsupported file type'), false);
        }
        cb(null, true);
      },
    }),
  )
  async addMediaPost(
    @Request() req: { user: { sub: string; role: string } },
    @Param('id') id: string,
    @Query('roomId') roomId: string | undefined,
    @Body() body: { content?: string },
    @UploadedFile() file: any,
  ) {
    if (!file) {
      throw new BadRequestException('media file is required');
    }
    const dto = { content: body?.content?.trim() ?? '' };
    const post = await this.forumService.addMediaPostToThread(req.user.sub, id, dto, file, roomId);
    return { postId: post.id, post };
  }

  @Get('posts/:id/replies')
  @ApiOperation({
    summary: 'Get replies to a post',
    description: 'Retourne toutes les réponses (posts) dont parentPostId = id du post. Chaque réponse inclut authorId, authorUsername, authorAvatar, authorRole.',
  })
  @ApiParam({ name: 'id', description: 'Post id' })
  @ApiQuery({ name: 'limit', required: false, description: 'Max replies (default 100, max 200)' })
  @ApiQuery({ name: 'offset', required: false, description: 'Skip N replies' })
  @ApiResponse({ status: 200, description: 'List of replies with author info' })
  async getRepliesToPost(
    @Param('id') id: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const limitNum = limit ? parseInt(limit, 10) : undefined;
    const offsetNum = offset ? parseInt(offset, 10) : undefined;
    return this.forumService.getRepliesToPost(id, { limit: limitNum, offset: offsetNum });
  }

  @Post('threads/:id/posts/voice')
  @ApiOperation({
    summary: 'Post a voice message (message vocal comme Messenger)',
    description: 'Comme le post texte: uniquement l’id du thread (URL) et le fichier vocal. Envoi en formulaire: voice (obligatoire), content (optionnel). Pas de post parent. Pas d’analyse IA pour envoi rapide.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiParam({ name: 'id', description: 'Thread id' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        voice: { type: 'string', format: 'binary', description: 'Fichier audio (enregistrement vocal, obligatoire)' },
        content: { type: 'string', description: 'Texte optionnel accompagnant le vocal' },
      },
      required: ['voice'],
    },
  })
  @UseInterceptors(
    FileInterceptor('voice', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        if (!file) return cb(new BadRequestException('voice file is required'), false);
        if (!file.mimetype?.startsWith('audio/')) {
          return cb(new BadRequestException('Only audio files are allowed for voice messages'), false);
        }
        cb(null, true);
      },
    }),
  )
  async addVoicePost(
    @Request() req: { user: { sub: string } },
    @Param('id') id: string,
    @Query('roomId') roomId: string | undefined,
    @Body() body: { content?: string },
    @UploadedFile() file: any,
  ) {
    if (!file) {
      throw new BadRequestException('voice file is required');
    }
    const post = await this.forumService.addVoicePostToThread(req.user.sub, id, file, {
      content: body?.content?.trim(),
      roomId,
    });
    return {
      success: true,
      data: { post },
      postId: post.id,
      post,
    };
  }

  @Get('posts/:id/reactions')
  @ApiOperation({ summary: 'Get reaction counts for a post' })
  @ApiParam({ name: 'id', description: 'Post id' })
  async getPostReactions(@Param('id') id: string) {
    return this.forumService.getReactionsForPost(id);
  }

  @Post('posts/:id/reactions')
  @ApiOperation({ summary: 'Add or change my reaction (like, love, celebrate, insightful, helpful)' })
  @ApiParam({ name: 'id', description: 'Post id' })
  @ApiBody({ schema: { type: 'object', properties: { type: { type: 'string', enum: ['like', 'love', 'celebrate', 'insightful', 'helpful'] } }, required: ['type'] } })
  async addReaction(
    @Request() req: { user: { sub: string } },
    @Param('id') id: string,
    @Body('type') type: 'like' | 'love' | 'celebrate' | 'insightful' | 'helpful',
  ) {
    if (!type) throw new BadRequestException('type is required');
    await this.forumService.addReaction(id, req.user.sub, type);
    return { success: true };
  }

  @Delete('posts/:id/reactions')
  @ApiOperation({ summary: 'Remove my reaction from post' })
  @ApiParam({ name: 'id', description: 'Post id' })
  async removeReaction(@Request() req: { user: { sub: string } }, @Param('id') id: string) {
    await this.forumService.removeReaction(id, req.user.sub);
    return { success: true };
  }

  @Get('posts/:id/edit-history')
  @ApiOperation({ summary: 'Get edit history for a post' })
  @ApiParam({ name: 'id', description: 'Post id' })
  async getPostEditHistory(@Param('id') id: string) {
    return this.forumService.getPostEditHistory(id);
  }

  @Patch('posts/:id')
  @ApiOperation({ summary: 'Edit post content (author or dev/admin)' })
  @ApiParam({ name: 'id', description: 'Post id' })
  async updatePost(
    @Request() req: { user: { sub: string; role: string } },
    @Param('id') id: string,
    @Body() dto: UpdatePostDto,
  ) {
    const isDevOrAdmin = req.user.role === 'devl' || req.user.role === 'admin';
    return this.forumService.updatePost(id, req.user.sub, dto, isDevOrAdmin);
  }

  @Delete('posts/:id')
  @ApiOperation({ summary: 'Soft delete a post (author, dev or admin)' })
  @ApiParam({ name: 'id', description: 'Post id' })
  async deletePost(@Request() req: { user: { sub: string; role: string } }, @Param('id') id: string) {
    const isDevOrAdmin = req.user.role === 'devl' || req.user.role === 'admin';
    await this.forumService.softDeletePost(id, req.user.sub, isDevOrAdmin);
    return { success: true };
  }

  @Post('reports')
  @ApiOperation({
    summary: 'Create a report for a thread or post',
    description: 'Report a thread or post for moderation. Gemini AI will suggest a ban duration based on the report.',
  })
  async createReport(@Request() req: { user: { sub: string } }, @Body() dto: CreateReportDto) {
    const report = await this.forumService.createReport(req.user.sub, dto);
    return {
      reportId: report.id,
      report,
      message: 'Report created successfully. AI has suggested a ban duration that the moderator can review.',
    };
  }

  @Post('posts/:id/report')
  @ApiOperation({
    summary: 'Report a post for moderation (deprecated: use POST /forum/reports instead)',
    deprecated: true,
  })
  @ApiParam({ name: 'id', description: 'Post id' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        reason: { type: 'string' },
      },
      required: ['reason'],
    },
  })
  async reportPost(
    @Request() req: { user: { sub: string } },
    @Param('id') id: string,
    @Body('reason') reason: string,
  ) {
    const mappedReason = REPORT_REASON_MAP[String(reason || '').toLowerCase().trim()] ?? reason;
    const report = await this.forumService.createReport(req.user.sub, {
      targetType: 'post',
      targetId: id,
      reason: mappedReason as 'spam' | 'off_topic' | 'toxicity' | 'harassment' | 'other',
    });
    return {
      reportId: report.id,
      report,
    };
  }

  @Post('users/:id/ban')
  @UseGuards(RolesGuard)
  @Roles('devl', 'admin')
  @ApiOperation({ summary: 'Ban a user from the forum (dev/admin only)' })
  @ApiParam({ name: 'id', description: 'User id to ban' })
  async banUser(
    @Request() req: { user: { sub: string } },
    @Param('id') id: string,
    @Body() dto: BanUserDto,
  ) {
    const ban = await this.forumService.banUser(id, req.user.sub, dto);
    return { banId: ban.id, ban };
  }

  @Post('users/:id/unban')
  @UseGuards(RolesGuard)
  @Roles('devl', 'admin')
  @ApiOperation({ summary: 'Remove all bans for a user (dev/admin only)' })
  @ApiParam({ name: 'id', description: 'User id to unban' })
  async unbanUser(@Param('id') id: string) {
    await this.forumService.unbanUser(id);
    return { success: true };
  }

  @Get('reports')
  @UseGuards(RolesGuard)
  @Roles('devl', 'admin')
  @ApiOperation({
    summary: 'List reports (dev/admin only)',
    description: 'Get all reports with optional filters by status and target type. Includes AI-suggested ban durations.',
  })
  @ApiQuery({ name: 'status', required: false, enum: ['pending', 'reviewed', 'dismissed'] })
  @ApiQuery({ name: 'targetType', required: false, enum: ['thread', 'post'] })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async listReports(
    @Query('status') status?: 'pending' | 'reviewed' | 'dismissed',
    @Query('targetType') targetType?: 'thread' | 'post',
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const limitNum = limit ? parseInt(limit, 10) : undefined;
    const offsetNum = offset ? parseInt(offset, 10) : undefined;
    return this.forumService.listReports({ status, targetType, limit: limitNum, offset: offsetNum });
  }

  @Get('owner/reports')
  @ApiOperation({ summary: 'List reports for communities I own' })
  @ApiQuery({ name: 'status', required: false, enum: ['pending', 'reviewed', 'dismissed'] })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  async listOwnerReports(
    @Request() req: { user: { sub: string } },
    @Query('status') status?: 'pending' | 'reviewed' | 'dismissed',
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const limitNum = limit ? parseInt(limit, 10) : undefined;
    const offsetNum = offset ? parseInt(offset, 10) : undefined;
    return this.forumService.listOwnerReports({
      ownerId: req.user.sub,
      status,
      limit: limitNum,
      offset: offsetNum,
    });
  }

  @Patch('reports/:id/resolve')
  @UseGuards(RolesGuard)
  @Roles('devl', 'admin')
  @ApiOperation({
    summary: 'Resolve or dismiss a report (dev/admin only)',
    description:
      'Review a report. You can accept the AI-suggested ban duration, choose a different duration, or choose not to ban. The developer has the final decision.',
  })
  @ApiParam({ name: 'id', description: 'Report id' })
  async resolveReport(
    @Request() req: { user: { sub: string } },
    @Param('id') id: string,
    @Body() dto: ResolveReportDto,
  ) {
    return this.forumService.resolveReport(id, req.user.sub, dto);
  }

  @Patch('owner/reports/:id/resolve')
  @ApiOperation({ summary: 'Resolve or dismiss a report for a community I own' })
  async resolveOwnerReport(
    @Request() req: { user: { sub: string } },
    @Param('id') id: string,
    @Body() dto: ResolveReportDto,
  ) {
    return this.forumService.resolveOwnerReport(id, req.user.sub, dto);
  }

  @Post('threads/:id/lock')
  @ApiOperation({ summary: 'Lock a thread (no new posts)' })
  @ApiParam({ name: 'id', description: 'Thread id' })
  async lockThread(
    @Request() req: { user: { sub: string; role: string } },
    @Param('id') id: string,
  ) {
    const isDevOrAdmin = req.user.role === 'devl' || req.user.role === 'admin';
    await this.forumService.lockThread(id, req.user.sub, isDevOrAdmin);
    return { success: true };
  }

  @Post('threads/:id/unlock')
  @ApiOperation({ summary: 'Unlock a thread' })
  @ApiParam({ name: 'id', description: 'Thread id' })
  async unlockThread(
    @Request() req: { user: { sub: string; role: string } },
    @Param('id') id: string,
  ) {
    const isDevOrAdmin = req.user.role === 'devl' || req.user.role === 'admin';
    await this.forumService.unlockThread(id, req.user.sub, isDevOrAdmin);
    return { success: true };
  }

  @Post('posts/:id/ai/moderate')
  @ApiOperation({
    summary: 'Ask Gemini to analyze a post for moderation (thread owner or dev/admin)',
    description:
      'Uses Gemini to generate a moderation suggestion (ACCEPTABLE / À REJETER + reason). The moderator still decides the action.',
  })
  @ApiParam({ name: 'id', description: 'Post id' })
  async moderatePostWithAI(
    @Request() req: { user: { sub: string; role: string } },
    @Param('id') id: string,
  ) {
    const isDevOrAdmin = req.user.role === 'devl' || req.user.role === 'admin';
    return this.forumService.analyzePostWithAI(id, req.user.sub, isDevOrAdmin);
  }

  @Post('threads/:id/presence')
  @ApiOperation({ summary: 'Update user presence in a thread' })
  async updatePresence(@Param('id') id: string, @Request() req: any) {
    const userId = req.user?.sub;
    if (userId) await this.forumService.updateThreadPresence(id, userId);
    return { success: true };
  }

  @Get('threads/:id/presence')
  @ApiOperation({ summary: 'Get count of active members in a thread' })
  async getPresenceCount(@Param('id') id: string) {
    const count = this.forumService.getThreadPresenceCount(id);
    return { count };
  }

  @Post('threads/:id/ai/summary')
  @ApiOperation({
    summary: 'Generate an AI summary of a thread (Gemini)',
    description: 'Returns a French summary of the thread, based on all visible posts.',
  })
  @ApiParam({ name: 'id', description: 'Thread id' })
  @ApiResponse({ status: 200, description: 'Summary generated' })
  async summarizeThread(@Param('id') id: string) {
    return this.forumService.summarizeThreadWithAI(id);
  }

  @Post('threads/:id/ai/suggest-reply')
  @ApiOperation({ summary: 'Get AI-suggested reply draft (Gemini)' })
  @ApiParam({ name: 'id', description: 'Thread id' })
  @ApiBody({ schema: { type: 'object', properties: { replyToPostId: { type: 'string' }, hint: { type: 'string' } } } })
  async suggestReply(
    @Param('id') id: string,
    @Body() body: { replyToPostId?: string; hint?: string },
  ) {
    return this.forumService.suggestReplyWithAI(id, body);
  }

  @Get('threads/:id/ai/recommended-posts')
  @ApiOperation({ summary: 'Get AI-recommended most useful posts in thread (Gemini)' })
  @ApiParam({ name: 'id', description: 'Thread id' })
  @ApiQuery({ name: 'limit', required: false })
  async recommendedPosts(@Param('id') id: string, @Query('limit') limit?: string) {
    const limitNum = limit ? parseInt(limit, 10) : 5;
    return this.forumService.getRecommendedPostsWithAI(id, limitNum);
  }

  @Post('posts/:id/ai/summary')
  @ApiOperation({ summary: 'TL;DR summary of a single post (Gemini)' })
  @ApiParam({ name: 'id', description: 'Post id' })
  async summarizePost(@Param('id') id: string) {
    return this.forumService.summarizePostWithAI(id);
  }

  @Post('posts/:id/translate')
  @ApiOperation({
    summary: 'Translate post content using AI (Gemini)',
    description: 'Translates the post content to the target language. Results are cached in the database to avoid repeated API calls.',
  })
  @ApiParam({ name: 'id', description: 'Post id' })
  async translatePost(@Param('id') id: string, @Body() dto: TranslatePostDto) {
    return this.forumService.translatePostWithAI(id, dto.targetLanguage);
  }

  @Post('posts/:id/ai/translate')
  @ApiOperation({
    summary: 'Translate post content (Gemini) - deprecated, use POST /forum/posts/:id/translate instead',
    deprecated: true,
  })
  @ApiParam({ name: 'id', description: 'Post id' })
  @ApiQuery({ name: 'lang', required: true, description: 'Target language code (e.g. en, es)' })
  async translatePostLegacy(@Param('id') id: string, @Query('lang') lang: string) {
    return this.forumService.translatePostWithAI(id, lang);
  }

  @Post('posts/:id/ai/toxicity')
  @ApiOperation({ summary: 'Analyze post for toxicity (Gemini, for mods)' })
  @ApiParam({ name: 'id', description: 'Post id' })
  async analyzeToxicity(@Param('id') id: string) {
    return this.forumService.analyzeToxicityWithAI(id);
  }

  @Post('ai/translate')
  @ApiOperation({
    summary: 'Translate text using AI (Gemini)',
    description:
      'Translates the given text to the target language. Accepts content + targetLanguage in body. Use this when you have text to translate without a post ID.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        content: { type: 'string', description: 'Text to translate' },
        targetLanguage: { type: 'string', description: 'Target language code (ISO 639-1, e.g. en, es, fr)' },
      },
      required: ['content', 'targetLanguage'],
    },
  })
  @ApiResponse({ status: 200, description: 'Translated text returned' })
  @ApiResponse({ status: 400, description: 'content is required' })
  async translateText(
    @Body() body: { content?: string; targetLanguage?: string },
  ): Promise<{ translatedContent: string; fromLang: string; toLang: string }> {
    const content = body?.content?.trim() ?? '';
    const targetLanguage = body?.targetLanguage?.trim() ?? 'en';
    if (!content) throw new BadRequestException('content is required');
    return this.forumService.translateTextWithAI(content, targetLanguage);
  }

  @Post('ai/suggest-tags')
  @ApiOperation({ summary: 'Get AI-suggested tags for a thread (Gemini)' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { title: { type: 'string' }, description: { type: 'string' }, firstPostContent: { type: 'string' } },
      required: ['title'],
    },
  })
  async suggestTags(@Body() body: { title: string; description?: string; firstPostContent?: string }) {
    return this.forumService.suggestTags(body.title, body.description, body.firstPostContent);
  }

  @Post('ai/suggest-thread-title')
  @ApiOperation({ summary: 'Suggest title and description from first post (Gemini)' })
  @ApiBody({ schema: { type: 'object', properties: { firstPostContent: { type: 'string' } }, required: ['firstPostContent'] } })
  async suggestThreadTitle(@Body('firstPostContent') firstPostContent: string) {
    return this.forumService.suggestThreadTitleWithAI(firstPostContent || '');
  }

  @Post('ai/ask')
  @ApiOperation({ summary: 'FAQ / bot: ask a question, get answer from forum context (Gemini)' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { question: { type: 'string' }, threadId: { type: 'string' }, gameId: { type: 'string' }, limit: { type: 'number' } },
      required: ['question'],
    },
  })
  async askForum(
    @Request() req: any,
    @Body() body: { question: string; threadId?: string; gameId?: string; limit?: number },
  ) {
    const me = this._getRequestUserId(req) || 'anonymous';
    await this.rateLimitService.check(me, 'ai-ask', 12, 60, this._getRequestIp(req));
    return this.forumService.askForumWithAI(body.question, body);
  }

  // ========== VOTING SYSTEM ==========

  @Post('posts/:postId/upvote')
  @ApiOperation({ summary: 'Upvote a post' })
  @ApiParam({ name: 'postId', description: 'Post ID' })
  @ApiResponse({ status: 200, description: 'Post upvoted successfully' })
  async upvotePost(@Param('postId') postId: string, @Request() req: { user: { sub: string } }) {
    await this.forumService.upvotePost(postId, req.user.sub);
    return { message: 'Post upvoted successfully' };
  }

  @Post('posts/:postId/downvote')
  @ApiOperation({ summary: 'Downvote a post' })
  @ApiParam({ name: 'postId', description: 'Post ID' })
  @ApiResponse({ status: 200, description: 'Post downvoted successfully' })
  async downvotePost(@Param('postId') postId: string, @Request() req: { user: { sub: string } }) {
    await this.forumService.downvotePost(postId, req.user.sub);
    return { message: 'Post downvoted successfully' };
  }

  @Delete('posts/:postId/vote')
  @ApiOperation({ summary: 'Remove vote from a post' })
  @ApiParam({ name: 'postId', description: 'Post ID' })
  @ApiResponse({ status: 200, description: 'Vote removed successfully' })
  async removeVote(@Param('postId') postId: string, @Request() req: { user: { sub: string } }) {
    await this.forumService.removeVote(postId, req.user.sub);
    return { message: 'Vote removed successfully' };
  }

  @Get('posts/:postId/votes')
  @ApiOperation({ summary: 'Get vote counts and user vote for a post' })
  @ApiParam({ name: 'postId', description: 'Post ID' })
  @ApiResponse({ status: 200, description: 'Vote counts retrieved' })
  async getPostVotes(@Param('postId') postId: string, @Request() req: { user: { sub: string } }) {
    return this.forumService.getPostVotes(postId, req.user.sub);
  }

  // ========== CATEGORIES ==========

  @Post('categories')
  @Roles('admin', 'devl')
  @UseGuards(RolesGuard)
  @ApiOperation({ summary: 'Create a new category (admin/dev only)' })
  @ApiBody({ type: CreateCategoryDto })
  @ApiResponse({ status: 201, description: 'Category created successfully' })
  async createCategory(@Body() dto: CreateCategoryDto, @Request() req: { user: { sub: string } }) {
    return this.forumService.createCategory(dto, req.user.sub);
  }

  @Get('categories')
  @ApiOperation({ summary: 'List all categories' })
  @ApiQuery({ name: 'includeHidden', required: false, type: Boolean, description: 'Include hidden categories (admin/dev only)' })
  @ApiResponse({ status: 200, description: 'Categories retrieved' })
  async listCategories(@Query('includeHidden') includeHidden?: string) {
    return this.forumService.listCategories(includeHidden === 'true');
  }

  @Get('categories/:categoryId')
  @ApiOperation({ summary: 'Get category by ID with stats' })
  @ApiParam({ name: 'categoryId', description: 'Category ID' })
  @ApiResponse({ status: 200, description: 'Category retrieved' })
  async getCategoryById(@Param('categoryId') categoryId: string) {
    return this.forumService.getCategoryById(categoryId);
  }

  @Patch('categories/:categoryId')
  @Roles('admin', 'devl')
  @UseGuards(RolesGuard)
  @ApiOperation({ summary: 'Update category (admin/dev only)' })
  @ApiParam({ name: 'categoryId', description: 'Category ID' })
  @ApiBody({ type: UpdateCategoryDto })
  @ApiResponse({ status: 200, description: 'Category updated successfully' })
  async updateCategory(
    @Param('categoryId') categoryId: string,
    @Body() dto: UpdateCategoryDto,
    @Request() req: { user: { sub: string } },
  ) {
    return this.forumService.updateCategory(categoryId, dto, req.user.sub);
  }

  @Delete('categories/:categoryId')
  @Roles('admin', 'devl')
  @UseGuards(RolesGuard)
  @ApiOperation({ summary: 'Delete category (admin/dev only)' })
  @ApiParam({ name: 'categoryId', description: 'Category ID' })
  @ApiResponse({ status: 200, description: 'Category deleted successfully' })
  async deleteCategory(@Param('categoryId') categoryId: string, @Request() req: { user: { sub: string } }) {
    await this.forumService.deleteCategory(categoryId, req.user.sub);
    return { message: 'Category deleted successfully' };
  }

  // ========== ACCEPTED ANSWER ==========

  @Post('threads/:threadId/accept-answer/:postId')
  @ApiOperation({ summary: 'Mark a post as the accepted answer (thread author or admin/dev only)' })
  @ApiParam({ name: 'threadId', description: 'Thread ID' })
  @ApiParam({ name: 'postId', description: 'Post ID to mark as accepted answer' })
  @ApiResponse({ status: 200, description: 'Answer accepted successfully' })
  async acceptAnswer(
    @Param('threadId') threadId: string,
    @Param('postId') postId: string,
    @Request() req: { user: { sub: string; role?: string } },
  ) {
    const isAdminOrDev = req.user.role === 'admin' || req.user.role === 'devl';
    await this.forumService.acceptAnswer(threadId, postId, req.user.sub, isAdminOrDev);
    return { message: 'Answer accepted successfully' };
  }

  @Delete('threads/:threadId/accept-answer')
  @ApiOperation({ summary: 'Unaccept the current accepted answer (thread author or admin/dev only)' })
  @ApiParam({ name: 'threadId', description: 'Thread ID' })
  @ApiResponse({ status: 200, description: 'Answer unaccepted successfully' })
  async unacceptAnswer(@Param('threadId') threadId: string, @Request() req: { user: { sub: string; role?: string } }) {
    const isAdminOrDev = req.user.role === 'admin' || req.user.role === 'devl';
    await this.forumService.unacceptAnswer(threadId, req.user.sub, isAdminOrDev);
    return { message: 'Answer unaccepted successfully' };
  }

  // ========== USER PROFILES & STATS ==========

  @Get('users/:userId/profile')
  @ApiOperation({ summary: 'Get user forum profile with stats' })
  @ApiParam({ name: 'userId', description: 'User ID' })
  @ApiResponse({ status: 200, description: 'User profile retrieved' })
  async getUserProfile(@Param('userId') userId: string) {
    return this.forumService.getUserProfile(userId);
  }

  @Get('users/leaderboard')
  @ApiOperation({ summary: 'Get leaderboard (top users by reputation)' })
  @ApiQuery({ name: 'period', required: false, enum: ['7d', '30d', 'all'], description: 'Time period for leaderboard' })
  @ApiQuery({ name: 'limit', required: false, type: Number, description: 'Number of users to return (max 100)' })
  @ApiResponse({ status: 200, description: 'Leaderboard retrieved' })
  async getLeaderboard(@Query('period') period?: '7d' | '30d' | 'all', @Query('limit') limit?: number) {
    return this.forumService.getLeaderboard(period || 'all', limit ? parseInt(limit.toString()) : 20);
  }

  // ========== BADGES ==========

  @Get('users/:userId/badges')
  @ApiOperation({ summary: 'Get user badges' })
  @ApiParam({ name: 'userId', description: 'User ID' })
  @ApiResponse({ status: 200, description: 'User badges retrieved' })
  async getUserBadges(@Param('userId') userId: string) {
    return this.forumService.getUserBadges(userId);
  }

  @Get('badges')
  @ApiOperation({ summary: 'List all available badges' })
  @ApiResponse({ status: 200, description: 'Badges retrieved' })
  async listBadges() {
    return this.forumService.listBadges();
  }

  // ========== BOOKMARKS ==========

  @Post('posts/:postId/bookmark')
  @ApiOperation({ summary: 'Add a bookmark for a post' })
  @ApiParam({ name: 'postId', description: 'Post ID' })
  @ApiBody({ schema: { type: 'object', properties: { note: { type: 'string' } } } })
  @ApiResponse({ status: 200, description: 'Bookmark added successfully' })
  async addBookmark(@Param('postId') postId: string, @Body('note') note: string, @Request() req: { user: { sub: string } }) {
    await this.forumService.addBookmark(req.user.sub, postId, note);
    return { message: 'Bookmark added successfully' };
  }

  @Delete('posts/:postId/bookmark')
  @ApiOperation({ summary: 'Remove a bookmark' })
  @ApiParam({ name: 'postId', description: 'Post ID' })
  @ApiResponse({ status: 200, description: 'Bookmark removed successfully' })
  async removeBookmark(@Param('postId') postId: string, @Request() req: { user: { sub: string } }) {
    await this.forumService.removeBookmark(req.user.sub, postId);
    return { message: 'Bookmark removed successfully' };
  }

  @Get('bookmarks')
  @ApiOperation({ summary: 'List user bookmarks' })
  @ApiQuery({ name: 'limit', required: false, type: Number, description: 'Number of bookmarks to return (max 100)' })
  @ApiQuery({ name: 'offset', required: false, type: Number, description: 'Offset for pagination' })
  @ApiResponse({ status: 200, description: 'Bookmarks retrieved' })
  async listMyBookmarks(@Request() req: { user: { sub: string } }, @Query('limit') limit?: number, @Query('offset') offset?: number) {
    return this.forumService.listMyBookmarks(req.user.sub, {
      limit: limit ? parseInt(limit.toString()) : undefined,
      offset: offset ? parseInt(offset.toString()) : undefined,
    });
  }

  // ========== TRENDING TOPICS ==========

  @Get('trending')
  @ApiOperation({ summary: 'Get trending threads based on recent activity' })
  @ApiQuery({ name: 'period', required: false, enum: ['24h', '7d', '30d'], description: 'Time period for trending calculation' })
  @ApiQuery({ name: 'limit', required: false, type: Number, description: 'Number of threads to return (max 50)' })
  @ApiResponse({ status: 200, description: 'Trending threads retrieved' })
  async getTrendingThreads(@Query('period') period?: '24h' | '7d' | '30d', @Query('limit') limit?: number) {
    return this.forumService.getTrendingThreads(period || '24h', limit ? parseInt(limit.toString()) : 10);
  }

  // ========== FORUM NOTIFICATIONS ==========

  @Get('notifications')
  @ApiOperation({
    summary: 'List forum notifications for current user',
    description: 'Returns forum-related notifications (mentions, thread replies). Optionally filter unread only.',
  })
  @ApiQuery({ name: 'limit', required: false, type: Number, description: 'Number of notifications to return (max 100)' })
  @ApiQuery({ name: 'offset', required: false, type: Number, description: 'Offset for pagination' })
  @ApiQuery({ name: 'unreadOnly', required: false, enum: ['true', 'false'], description: 'Filter only unread notifications' })
  @ApiResponse({ status: 200, description: 'Forum notifications retrieved' })
  async listForumNotifications(
    @Request() req: { user: { sub: string } },
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @Query('unreadOnly') unreadOnly?: string,
  ) {
    return this.forumService.getForumNotifications(req.user.sub, {
      limit: limit ? parseInt(limit, 10) : undefined,
      offset: offset ? parseInt(offset, 10) : undefined,
      unreadOnly: unreadOnly === 'true',
    });
  }

  @Patch('notifications/:id/read')
  @ApiOperation({ summary: 'Mark a forum notification as read' })
  @ApiParam({ name: 'id', description: 'Notification id' })
  @ApiResponse({ status: 200, description: 'Notification marked as read' })
  async markForumNotificationAsRead(@Request() req: { user: { sub: string } }, @Param('id') id: string) {
    await this.forumService.markForumNotificationAsRead(id, req.user.sub);
    return { success: true };
  }

  @Patch('notifications/read-all')
  @ApiOperation({ summary: 'Mark all forum notifications as read' })
  @ApiResponse({ status: 200, description: 'All forum notifications marked as read' })
  async markAllForumNotificationsAsRead(@Request() req: { user: { sub: string } }) {
    await this.forumService.markAllForumNotificationsAsRead(req.user.sub);
    return { success: true };
  }

  // ========== CHANNELS (Discord-like) ==========

  @Post('channels')
  @ApiOperation({ summary: 'Create a new channel (forum owner or admin)' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Channel name' },
        type: { type: 'string', enum: ['text', 'voice', 'announcement', 'forum'], description: 'Channel type' },
        description: { type: 'string', description: 'Channel description' },
        isNSFW: { type: 'boolean', description: 'NSFW channel' },
        slowModeSeconds: { type: 'number', description: 'Slow mode in seconds' },
      },
      required: ['name'],
    },
  })
  async createChannel(
    @Request() req: any,
    @Query('forumId') forumId?: string,
    @Body() dto?: any,
  ) {
    const meId = this._getRequestUserId(req);
    if (!meId) {
      throw new ForbiddenException('User not authenticated');
    }
    const resolvedForumId = (forumId?.trim() || dto?.forumId?.toString()?.trim() || '');
    if (!resolvedForumId) {
      throw new BadRequestException('forumId is required');
    }
    await this._requireForumAccess(resolvedForumId, req);
    const perm = await this.forumManagementService.checkUserPermission(resolvedForumId, meId);
    if (!perm.isOwner && !perm.isAdmin) {
      throw new ForbiddenException('Only forum owner or admins can create channels');
    }
    const channel = await this.forumChatService.createChannel(resolvedForumId, meId, dto ?? {});
    return { channelId: (channel as any)._id?.toString(), channel };
  }

  @Get('channels')
  @ApiOperation({ summary: 'Get all channels' })
  async getChannels(@Request() req: any, @Query('forumId') forumId?: string) {
    const resolvedForumId = forumId?.trim() || '';
    if (!resolvedForumId) {
      throw new BadRequestException('forumId query parameter is required');
    }
    await this._requireForumAccess(resolvedForumId, req);
    return this.forumChatService.getChannels(resolvedForumId);
  }

  @Post('channels/:channelId/ensure-thread')
  @ApiOperation({
    summary: 'Ensure a text channel has a linked forum thread',
    description: 'Creates a forum thread and stores linkedThreadId in channel.settings if missing (legacy channels).',
  })
  @ApiParam({ name: 'channelId', description: 'Text channel ID' })
  async ensureChannelLinkedThread(
    @Request() req: any,
    @Param('channelId') channelId: string,
    @Query('forumId') forumId?: string,
  ) {
    const meId = this._getRequestUserId(req);
    if (!meId) {
      throw new ForbiddenException('User not authenticated');
    }
    const resolvedForumId = forumId?.trim() || '';
    if (!resolvedForumId) {
      throw new BadRequestException('forumId query parameter is required');
    }
    await this._requireForumAccess(resolvedForumId, req);
    const channel = await this.forumChatService.ensureLinkedThreadForTextChannel(
      resolvedForumId,
      channelId,
      meId,
    );
    return { channelId: (channel as any)._id?.toString(), channel };
  }

  @Post('channels/:channelId/messages')
  @ApiOperation({ summary: 'Send a message to a channel' })
  @ApiParam({ name: 'channelId', description: 'Channel ID' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        content: { type: 'string', description: 'Message content' },
        type: { type: 'string', enum: ['user', 'system', 'bot', 'announcement'], description: 'Message type' },
        replyToMessageId: { type: 'string', description: 'Reply to message ID' },
        attachments: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['image', 'file', 'link'] },
              url: { type: 'string' },
              filename: { type: 'string' },
              size: { type: 'number' },
            },
          },
        },
      },
      required: ['content'],
    },
  })
  async sendMessage(
    @Request() req: { user: { sub: string } },
    @Param('channelId') channelId: string,
    @Query('forumId') forumId?: string,
    @Body() dto?: any,
  ) {
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    const message = await this.forumChatService.createMessage(resolvedForumId, channelId, req.user.sub, dto);
    return { messageId: (message as any)._id?.toString(), message };
  }

  @Get('channels/:channelId/messages')
  @ApiOperation({ summary: 'Get messages from a channel' })
  @ApiParam({ name: 'channelId', description: 'Channel ID' })
  @ApiQuery({ name: 'limit', required: false, description: 'Max messages (default 50)' })
  @ApiQuery({ name: 'before', required: false, description: 'Get messages before this timestamp' })
  async getChannelMessages(
    @Request() req: any,
    @Param('channelId') channelId: string,
    @Query('forumId') forumId?: string,
    @Query('limit') limit?: string,
    @Query('before') before?: string,
  ) {
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    const limitNum = limit ? parseInt(limit, 10) : 50;
    return this.forumChatService.getMessages(resolvedForumId, channelId, limitNum, before);
  }

  @Post('channels/:channelId/voice/join')
  @ApiOperation({ summary: 'Join a voice channel' })
  @ApiParam({ name: 'channelId', description: 'Voice channel ID' })
  async joinVoiceChannel(
    @Request() req: { user: { sub: string } },
    @Param('channelId') channelId: string,
    @Query('forumId') forumId?: string,
  ) {
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    const channel = await this.forumChatService.joinVoiceChannel(resolvedForumId, channelId, req.user.sub);
    return { channel };
  }

  @Post('channels/:channelId/voice/leave')
  @ApiOperation({ summary: 'Leave a voice channel' })
  @ApiParam({ name: 'channelId', description: 'Voice channel ID' })
  async leaveVoiceChannel(
    @Request() req: { user: { sub: string } },
    @Param('channelId') channelId: string,
    @Query('forumId') forumId?: string,
  ) {
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    const channel = await this.forumChatService.leaveVoiceChannel(resolvedForumId, channelId, req.user.sub);
    return { channel };
  }

  @Get('channels/:channelId/voice/participants')
  @ApiOperation({ summary: 'Get voice channel participants' })
  @ApiParam({ name: 'channelId', description: 'Voice channel ID' })
  async getVoiceChannelParticipants(
    @Request() req: any,
    @Param('channelId') channelId: string,
    @Query('forumId') forumId?: string,
  ) {
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    const { participants, voiceStates } = await this.forumChatService.getVoiceChannelParticipantsWithStates(
      resolvedForumId,
      channelId,
    );
    return { participants, voiceStates };
  }

  @Patch('channels/:channelId/voice/state')
  @ApiOperation({ summary: 'Mettre à jour mute / sourd pour le salon vocal (état persisté côté serveur)' })
  @ApiParam({ name: 'channelId', description: 'Voice channel ID' })
  @ApiBody({ type: PatchVoiceChannelStateDto })
  async patchVoiceChannelState(
    @Request() req: any,
    @Param('channelId') channelId: string,
    @Body() dto: PatchVoiceChannelStateDto,
    @Query('forumId') forumId?: string,
  ) {
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    const userId = this._getRequestUserId(req);
    const { voiceState, channel } = await this.forumChatService.patchVoiceParticipantState(
      resolvedForumId,
      channelId,
      userId,
      { muted: dto.muted, deafened: dto.deafened },
    );
    return { voiceState, channel };
  }

  @Post('channels/:channelId/voice/signal')
  @ApiOperation({ summary: 'Send WebRTC signaling or screen-share presence for a voice channel' })
  @ApiParam({ name: 'channelId', description: 'Voice channel ID' })
  @ApiBody({ type: SendVoiceSignalDto })
  async sendVoiceChannelSignal(
    @Request() req: any,
    @Param('channelId') channelId: string,
    @Body() dto: SendVoiceSignalDto,
    @Query('forumId') forumId?: string,
  ) {
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    const userId = this._getRequestUserId(req);
    return this.forumVoiceSignalService.sendSignal(resolvedForumId, channelId, userId, {
      type: dto.type,
      toUserId: dto.toUserId,
      payload: dto.payload,
    });
  }

  @Get('channels/:channelId/voice/signals')
  @ApiOperation({ summary: 'Poll WebRTC / screen-share signals for the current user in a voice channel' })
  @ApiParam({ name: 'channelId', description: 'Voice channel ID' })
  @ApiQuery({ name: 'since', required: false, description: 'ISO timestamp — only newer events' })
  @ApiQuery({ name: 'limit', required: false })
  async pollVoiceChannelSignals(
    @Request() req: any,
    @Param('channelId') channelId: string,
    @Query('forumId') forumId?: string,
    @Query('since') since?: string,
    @Query('limit') limit?: string,
  ) {
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    const userId = this._getRequestUserId(req);
    const limitNum = limit ? parseInt(limit, 10) : undefined;
    return this.forumVoiceSignalService.listSignals(resolvedForumId, channelId, userId, {
      since: since?.trim(),
      limit: limitNum,
    });
  }

  @Patch('channels/:channelId/messages/:messageId')
  @ApiOperation({ summary: 'Edit a message (message author only)' })
  @ApiParam({ name: 'channelId', description: 'Channel ID' })
  @ApiParam({ name: 'messageId', description: 'Message ID' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        content: { type: 'string', description: 'New message content' },
      },
      required: ['content'],
    },
  })
  async editMessage(
    @Request() req: { user: { sub: string } },
    @Param('channelId') channelId: string,
    @Param('messageId') messageId: string,
    @Query('forumId') forumId?: string,
    @Body() body?: { content: string },
  ) {
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    if (!body?.content) {
      throw new BadRequestException('content is required');
    }
    const message = await this.forumChatService.editMessage(
      resolvedForumId,
      channelId,
      messageId,
      req.user.sub,
      body.content,
    );
    return { message };
  }

  @Delete('channels/:channelId/messages/:messageId')
  @ApiOperation({ summary: 'Delete a message (author or moderator)' })
  @ApiParam({ name: 'channelId', description: 'Channel ID' })
  @ApiParam({ name: 'messageId', description: 'Message ID' })
  async deleteMessage(
    @Request() req: { user: { sub: string; role: string } },
    @Param('channelId') channelId: string,
    @Param('messageId') messageId: string,
    @Query('forumId') forumId?: string,
  ) {
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    const isModerator = req.user.role === 'devl' || req.user.role === 'admin';
    await this.forumChatService.deleteMessage(
      resolvedForumId,
      channelId,
      messageId,
      req.user.sub,
      isModerator,
    );
    return { success: true };
  }

  @Post('channels/:channelId/messages/:messageId/reactions')
  @ApiOperation({ summary: 'Add reaction to a message' })
  @ApiParam({ name: 'channelId', description: 'Channel ID' })
  @ApiParam({ name: 'messageId', description: 'Message ID' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        emoji: { type: 'string', description: 'Emoji to react with' },
      },
      required: ['emoji'],
    },
  })
  async addMessageReaction(
    @Request() req: { user: { sub: string } },
    @Param('channelId') channelId: string,
    @Param('messageId') messageId: string,
    @Query('forumId') forumId?: string,
    @Body() body?: { emoji: string },
  ) {
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    if (!body?.emoji) {
      throw new BadRequestException('emoji is required');
    }
    await this.forumChatService.addReaction(
      resolvedForumId,
      channelId,
      messageId,
      req.user.sub,
      body.emoji,
    );
    return { success: true };
  }

  @Get('channels/search')
  @ApiOperation({ summary: 'Search messages across channels' })
  @ApiQuery({ name: 'q', required: true, description: 'Search query' })
  @ApiQuery({ name: 'channelId', required: false, description: 'Limit search to specific channel' })
  @ApiQuery({ name: 'userId', required: false, description: 'Limit search to specific user' })
  @ApiQuery({ name: 'limit', required: false, description: 'Max results (default 20)' })
  async searchMessages(
    @Request() req: any,
    @Query('q') q: string,
    @Query('channelId') channelId?: string,
    @Query('userId') userId?: string,
    @Query('forumId') forumId?: string,
    @Query('limit') limit?: string,
  ) {
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    const limitNum = limit ? parseInt(limit, 10) : 20;
    return this.forumChatService.searchMessages(resolvedForumId, q, channelId, userId, limitNum);
  }

  // ========== MUSIC BOT (YouTube) ==========

  @Get('music/search')
  @ApiOperation({ summary: 'Search YouTube videos' })
  @ApiQuery({ name: 'q', required: true, description: 'Search query' })
  @ApiQuery({ name: 'limit', required: false, description: 'Max results (default 5)' })
  async searchYouTube(@Query('q') q: string, @Query('limit') limit?: string) {
    const limitNum = limit ? parseInt(limit, 10) : 5;
    return this.forumMusicService.searchYouTube(q, limitNum);
  }

  @Get('channels/:channelId/music/queue')
  @ApiOperation({ summary: 'Get music queue for a channel' })
  @ApiParam({ name: 'channelId', description: 'Channel ID' })
  async getMusicQueue(
    @Request() req: any,
    @Param('channelId') channelId: string,
    @Query('forumId') forumId?: string,
  ) {
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    return this.forumMusicService.getMusicQueue(resolvedForumId, channelId);
  }

  @Post('channels/:channelId/music/queue')
  @ApiOperation({ summary: 'Add a track to the music queue' })
  @ApiParam({ name: 'channelId', description: 'Channel ID' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        url: { type: 'string' },
        duration: { type: 'number' },
        thumbnail: { type: 'string' },
        artist: { type: 'string' },
        platform: { type: 'string' },
        metadata: { type: 'object' },
      },
      required: ['title', 'url', 'duration', 'thumbnail'],
    },
  })
  async addToQueue(
    @Request() req: { user: { sub: string } },
    @Param('channelId') channelId: string,
    @Query('forumId') forumId?: string,
    @Body() trackData?: any,
  ) {
    await this.rateLimitService.check(req.user.sub, 'music-queue', 15, 60, this._getRequestIp(req));
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    const track = {
      ...trackData,
      requestedBy: req.user.sub,
    };
    return this.forumMusicService.addTrackToQueue(resolvedForumId, channelId, track);
  }

  @Delete('channels/:channelId/music/queue/:trackIndex')
  @ApiOperation({ summary: 'Remove a track from the music queue' })
  @ApiParam({ name: 'channelId', description: 'Channel ID' })
  @ApiParam({ name: 'trackIndex', description: 'Track index in queue' })
  async removeFromQueue(
    @Request() req: any,
    @Param('channelId') channelId: string,
    @Param('trackIndex') trackIndex: string,
    @Query('forumId') forumId?: string,
  ) {
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    const index = parseInt(trackIndex, 10);
    return this.forumMusicService.removeTrackFromQueue(resolvedForumId, channelId, index);
  }

  @Post('channels/:channelId/music/skip')
  @ApiOperation({ summary: 'Skip to next track in queue' })
  @ApiParam({ name: 'channelId', description: 'Channel ID' })
  async skipTrack(
    @Request() req: any,
    @Param('channelId') channelId: string,
    @Query('forumId') forumId?: string,
  ) {
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    return this.forumMusicService.skipTrack(resolvedForumId, channelId);
  }

  @Post('channels/:channelId/music/play')
  @ApiOperation({ summary: 'Start or resume music playback' })
  @ApiParam({ name: 'channelId', description: 'Channel ID' })
  async playMusic(
    @Request() req: any,
    @Param('channelId') channelId: string,
    @Query('forumId') forumId?: string,
  ) {
    const me = this._getRequestUserId(req);
    if (me) await this.rateLimitService.check(me, 'music-play', 40, 60, this._getRequestIp(req));
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    return this.forumMusicService.createOrUpdateQueue(resolvedForumId, channelId, {
      isPlaying: true,
      isPaused: false,
    });
  }

  @Get('channels/:channelId/music/resolve-stream')
  @ApiOperation({ summary: 'Resolve a direct audio stream URL from YouTube URL' })
  @ApiParam({ name: 'channelId', description: 'Channel ID' })
  async resolveMusicStream(
    @Request() req: any,
    @Param('channelId') channelId: string,
    @Query('forumId') forumId: string | undefined,
    @Query('url') url: string | undefined,
  ) {
    const me = this._getRequestUserId(req);
    if (me) await this.rateLimitService.check(me, 'music-resolve', 20, 60, this._getRequestIp(req));
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    const result = await this.forumMusicService.resolveTrackStream((url || '').trim());
    const streamPath = `/forum/channels/${encodeURIComponent(channelId)}/music/stream?forumId=${encodeURIComponent(resolvedForumId)}&token=${encodeURIComponent(result.streamToken)}`;
    return {
      success: true,
      data: {
        channelId,
        title: result.title,
        expiresIn: result.expiresIn,
        streamUrl: streamPath,
      },
    };
  }

  @Get('channels/:channelId/music/stream')
  @ApiOperation({ summary: 'Proxy YouTube audio stream through backend using one-time token' })
  @ApiParam({ name: 'channelId', description: 'Channel ID' })
  async streamMusic(
    @Request() req: any,
    @Param('channelId') channelId: string,
    @Query('forumId') forumId: string | undefined,
    @Query('token') token: string | undefined,
    @Res() res: any,
  ) {
    const me = this._getRequestUserId(req);
    if (me) await this.rateLimitService.check(me, 'music-stream', 30, 60, this._getRequestIp(req));
    if (!this.warnedStreamingProxyCost) {
      this.warnedStreamingProxyCost = true;
      this.logger.warn(
        'Music stream proxy endpoint is active. This increases backend bandwidth/CPU cost at scale.',
      );
    }
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    const { url, title } = await this.forumMusicService.consumeStreamToken((token || '').trim());
    const stream = await this.forumMusicService.createAudioStream(url);
    const safeName = String(title || channelId || 'track').replace(/[^\w.-]+/g, '_').slice(0, 80);
    res.setHeader('Content-Type', 'audio/webm');
    res.setHeader('Content-Disposition', `inline; filename="${safeName}.webm"`);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.status(502).json({ message: 'Failed to proxy audio stream' });
      } else {
        res.end();
      }
    });
    req.on('close', () => {
      stream.destroy();
    });
    stream.pipe(res);
  }

  @Post('channels/:channelId/music/pause')
  @ApiOperation({ summary: 'Pause music playback' })
  @ApiParam({ name: 'channelId', description: 'Channel ID' })
  async pauseMusic(
    @Request() req: any,
    @Param('channelId') channelId: string,
    @Query('forumId') forumId?: string,
  ) {
    const me = this._getRequestUserId(req);
    if (me) await this.rateLimitService.check(me, 'music-pause', 50, 60, this._getRequestIp(req));
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    return this.forumMusicService.createOrUpdateQueue(resolvedForumId, channelId, { isPaused: true });
  }

  @Post('channels/:channelId/music/stop')
  @ApiOperation({ summary: 'Stop music playback' })
  @ApiParam({ name: 'channelId', description: 'Channel ID' })
  async stopMusic(
    @Request() req: any,
    @Param('channelId') channelId: string,
    @Query('forumId') forumId?: string,
  ) {
    const me = this._getRequestUserId(req);
    if (me) await this.rateLimitService.check(me, 'music-stop', 50, 60, this._getRequestIp(req));
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    return this.forumMusicService.createOrUpdateQueue(resolvedForumId, channelId, {
      isPlaying: false,
      isPaused: false,
    });
  }

  @Post('channels/:channelId/music/volume')
  @ApiOperation({ summary: 'Set music volume' })
  @ApiParam({ name: 'channelId', description: 'Channel ID' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        volume: { type: 'number', minimum: 0, maximum: 2, description: 'Volume level (0.0 to 2.0)' },
      },
      required: ['volume'],
    },
  })
  async setVolume(
    @Request() req: any,
    @Param('channelId') channelId: string,
    @Query('forumId') forumId: string | undefined,
    @Body('volume') volume: number,
  ) {
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    return this.forumMusicService.setVolume(resolvedForumId, channelId, volume);
  }

  @Post('channels/:channelId/music/loop')
  @ApiOperation({ summary: 'Set loop mode' })
  @ApiParam({ name: 'channelId', description: 'Channel ID' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        mode: { type: 'string', enum: ['off', 'single', 'queue'], description: 'Loop mode' },
      },
      required: ['mode'],
    },
  })
  async setLoopMode(
    @Request() req: any,
    @Param('channelId') channelId: string,
    @Query('forumId') forumId: string | undefined,
    @Body('mode') mode: 'off' | 'single' | 'queue',
  ) {
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    return this.forumMusicService.setLoopMode(resolvedForumId, channelId, mode);
  }

  @Post('channels/:channelId/music/shuffle')
  @ApiOperation({ summary: 'Shuffle the music queue' })
  @ApiParam({ name: 'channelId', description: 'Channel ID' })
  async shuffleQueue(
    @Request() req: any,
    @Param('channelId') channelId: string,
    @Query('forumId') forumId?: string,
  ) {
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    return this.forumMusicService.shuffleQueue(resolvedForumId, channelId);
  }

  @Post('channels/:channelId/music/clear')
  @ApiOperation({ summary: 'Clear the music queue' })
  @ApiParam({ name: 'channelId', description: 'Channel ID' })
  async clearQueue(
    @Request() req: any,
    @Param('channelId') channelId: string,
    @Query('forumId') forumId?: string,
  ) {
    const resolvedForumId = forumId?.trim() || 'default-forum';
    await this._requireForumAccess(resolvedForumId, req);
    return this.forumMusicService.clearQueue(resolvedForumId, channelId);
  }

  @Patch('posts/:id/pin')
  @ApiOperation({ summary: 'Toggle pin status of a post (thread owner only)' })
  @ApiParam({ name: 'id', description: 'Post id' })
  async togglePinPost(@Request() req: any, @Param('id') postId: string) {
    const userId = this._getRequestUserId(req);
    if (!userId) throw new ForbiddenException('User not authenticated');
    return this.forumService.togglePinPost(userId, postId);
  }

  /**
   * Registered last so static segments (/forum/channels, /forum/threads, …) are not captured as :forumId.
   */
  @Get(':forumId')
  @ApiOperation({
    summary: 'Get forum details',
    description: 'Returns detailed information about a specific forum',
  })
  @ApiParam({ name: 'forumId', description: 'The ID of the forum' })
  @ApiResponse({ status: 200, description: 'Forum details retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Forum not found' })
  async getForum(@Param('forumId') forumId: string, @Request() req: any) {
    await this._requireForumAccess(forumId, req);
    return this.forumManagementService.getForum(forumId);
  }
}

