import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { ForbiddenException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Server, Socket } from 'socket.io';
import { ForumChatService } from './forum-chat.service';
import { ForumVoiceSignalService } from './forum-voice-signal.service';

type VoiceJoinPayload = { forumId: string; channelId: string };
type VoiceLeavePayload = { forumId: string; channelId: string };
type VoiceStatePayload = { forumId: string; channelId: string; muted?: boolean; deafened?: boolean };
type VoiceSignalPayload = {
  forumId: string;
  channelId: string;
  toUserId?: string;
  type: 'offer' | 'answer' | 'ice' | 'screen_share_start' | 'screen_share_stop';
  payload?: Record<string, any>;
};

@WebSocketGateway({
  namespace: '/voice',
  cors: { origin: '*' },
})
export class ForumVoiceGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(ForumVoiceGateway.name);
  private readonly socketToUser = new Map<string, string>();
  private readonly userToSockets = new Map<string, Set<string>>();
  private readonly socketToRooms = new Map<string, Set<string>>();

  constructor(
    private readonly jwtService: JwtService,
    private readonly forumChatService: ForumChatService,
    private readonly forumVoiceSignalService: ForumVoiceSignalService,
  ) {}

  private roomKey(forumId: string, channelId: string): string {
    return `${forumId}:${channelId}`;
  }

  private parseToken(client: Socket): string {
    const authToken = (client.handshake.auth as any)?.token;
    if (typeof authToken === 'string' && authToken.trim().length > 0) return authToken.trim();
    const header = client.handshake.headers?.authorization;
    if (typeof header === 'string' && header.startsWith('Bearer ')) return header.slice(7).trim();
    return '';
  }

  private async authUserId(client: Socket): Promise<string> {
    const token = this.parseToken(client);
    if (!token) throw new ForbiddenException('Missing websocket auth token');
    const payload = await this.jwtService.verifyAsync<{ sub?: string }>(token);
    const userId = payload?.sub?.toString().trim();
    if (!userId) throw new ForbiddenException('Invalid websocket token payload');
    return userId;
  }

  private bindSocketUser(socketId: string, userId: string) {
    this.socketToUser.set(socketId, userId);
    const set = this.userToSockets.get(userId) ?? new Set<string>();
    set.add(socketId);
    this.userToSockets.set(userId, set);
  }

  private unbindSocket(socketId: string) {
    const userId = this.socketToUser.get(socketId);
    if (userId) {
      const set = this.userToSockets.get(userId);
      if (set) {
        set.delete(socketId);
        if (set.size === 0) this.userToSockets.delete(userId);
      }
    }
    this.socketToUser.delete(socketId);
    this.socketToRooms.delete(socketId);
  }

  private trackRoom(socketId: string, room: string) {
    const rooms = this.socketToRooms.get(socketId) ?? new Set<string>();
    rooms.add(room);
    this.socketToRooms.set(socketId, rooms);
  }

  async handleConnection(client: Socket) {
    try {
      const userId = await this.authUserId(client);
      this.bindSocketUser(client.id, userId);
      client.emit('voice:ready', { userId, socketId: client.id });
    } catch (e: any) {
      this.logger.warn(`Socket auth failed: ${e?.message || e}`);
      client.emit('voice:error', { message: 'Unauthorized websocket connection' });
      client.disconnect(true);
    }
  }

  async handleDisconnect(client: Socket) {
    const userId = this.socketToUser.get(client.id);
    const roomKeys = Array.from(this.socketToRooms.get(client.id) ?? []);
    this.unbindSocket(client.id);
    if (!userId) return;

    // Best-effort cleanup: remove user from channel participants for rooms this socket had joined.
    for (const finalKey of roomKeys) {
      const parts = finalKey.split(':');
      if (parts.length < 2) continue;
      const channelId = parts.pop()!;
      const forumId = parts.join(':');
      try {
        await this.forumChatService.leaveVoiceChannel(forumId, channelId, userId);
        const { participants, voiceStates } =
          await this.forumChatService.getVoiceChannelParticipantsWithStates(forumId, channelId);
        this.server.to(finalKey).emit('voice:participants', {
          forumId,
          channelId,
          participants,
          voiceStates,
        });
        this.server.to(finalKey).emit('voice:user-left', { forumId, channelId, userId });
      } catch (_) {}
    }
  }

  @SubscribeMessage('voice:join')
  async handleJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: VoiceJoinPayload,
  ) {
    const userId = await this.authUserId(client);
    const forumId = (body?.forumId || '').trim();
    const channelId = (body?.channelId || '').trim();
    if (!forumId || !channelId) throw new ForbiddenException('forumId and channelId are required');

    await this.forumChatService.joinVoiceChannel(forumId, channelId, userId);
    const room = this.roomKey(forumId, channelId);
    await client.join(room);
    this.trackRoom(client.id, room);

    const { participants, voiceStates } =
      await this.forumChatService.getVoiceChannelParticipantsWithStates(forumId, channelId);

    this.server.to(room).emit('voice:participants', { forumId, channelId, participants, voiceStates });
    this.server.to(room).emit('voice:user-joined', { forumId, channelId, userId });
    return { ok: true, forumId, channelId, userId, participants, voiceStates };
  }

  @SubscribeMessage('voice:leave')
  async handleLeave(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: VoiceLeavePayload,
  ) {
    const userId = await this.authUserId(client);
    const forumId = (body?.forumId || '').trim();
    const channelId = (body?.channelId || '').trim();
    if (!forumId || !channelId) throw new ForbiddenException('forumId and channelId are required');

    await this.forumChatService.leaveVoiceChannel(forumId, channelId, userId);
    const room = this.roomKey(forumId, channelId);
    await client.leave(room);
    const rooms = this.socketToRooms.get(client.id);
    rooms?.delete(room);

    const { participants, voiceStates } =
      await this.forumChatService.getVoiceChannelParticipantsWithStates(forumId, channelId);
    this.server.to(room).emit('voice:participants', { forumId, channelId, participants, voiceStates });
    this.server.to(room).emit('voice:user-left', { forumId, channelId, userId });
    return { ok: true };
  }

  @SubscribeMessage('voice:state')
  async handleState(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: VoiceStatePayload,
  ) {
    const userId = await this.authUserId(client);
    const forumId = (body?.forumId || '').trim();
    const channelId = (body?.channelId || '').trim();
    if (!forumId || !channelId) throw new ForbiddenException('forumId and channelId are required');

    const { voiceState } = await this.forumChatService.patchVoiceParticipantState(
      forumId,
      channelId,
      userId,
      { muted: body?.muted, deafened: body?.deafened },
    );
    const room = this.roomKey(forumId, channelId);
    this.server.to(room).emit('voice:state', { forumId, channelId, userId, voiceState });
    return { ok: true, voiceState };
  }

  @SubscribeMessage('voice:signal')
  async handleSignal(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: VoiceSignalPayload,
  ) {
    const fromUserId = await this.authUserId(client);
    const forumId = (body?.forumId || '').trim();
    const channelId = (body?.channelId || '').trim();
    if (!forumId || !channelId) throw new ForbiddenException('forumId and channelId are required');

    const res = await this.forumVoiceSignalService.sendSignal(forumId, channelId, fromUserId, {
      type: body.type,
      toUserId: body.toUserId,
      payload: body.payload,
    });
    const toUserId = (body?.toUserId || '').trim();
    const eventPayload = {
      id: res.signalId,
      forumId,
      channelId,
      fromUserId,
      toUserId,
      type: body.type,
      payload: body.payload ?? {},
      createdAt: new Date().toISOString(),
    };

    if (toUserId) {
      const socketIds = this.userToSockets.get(toUserId);
      if (socketIds != null) {
        for (const sid of socketIds) {
          this.server.to(sid).emit('voice:signal', eventPayload);
        }
      }
    } else {
      const room = this.roomKey(forumId, channelId);
      this.server.to(room).emit('voice:signal', eventPayload);
    }

    return { ok: true, signalId: res.signalId };
  }
}

