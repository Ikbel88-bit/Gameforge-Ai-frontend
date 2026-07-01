import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Document } from 'mongoose';
import { ConfigService } from '@nestjs/config';
import * as ytdl from '@distube/ytdl-core';
import { createHash, randomUUID } from 'crypto';
import { ForumMusicQueue, ForumMusicTrack } from './schemas/forum-music.schema';
import { RedisService } from '../common/services/redis.service';

interface YouTubeSearchResult {
  id: {
    videoId: string;
  };
  snippet: {
    title: string;
    channelTitle: string;
    thumbnails: {
      default: { url: string };
      medium?: { url: string };
      high?: { url: string };
    };
    publishedAt: string;
  };
}

interface YouTubeVideoDetails {
  id: string;
  contentDetails: {
    duration: string; // ISO 8601 duration (PT4M13S)
  };
  statistics?: {
    viewCount: string;
    likeCount: string;
  };
}

@Injectable()
export class ForumMusicService {
  private readonly logger = new Logger(ForumMusicService.name);
  private readonly youtubeApiKey: string;
  private readonly youtubeApiUrl = 'https://www.googleapis.com/youtube/v3';
  private readonly hardQueueLimit = 200;

  constructor(
    @InjectModel(ForumMusicQueue.name)
    private readonly musicQueueModel: Model<ForumMusicQueue>,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
  ) {
    this.youtubeApiKey = this.configService.get<string>('YOUTUBE_API_KEY') || '';
    if (!this.youtubeApiKey) {
      this.logger.warn('YouTube API key not configured');
    }
  }

  async searchYouTube(query: string, maxResults: number = 5): Promise<ForumMusicTrack[]> {
    if (!this.youtubeApiKey) {
      throw new BadRequestException('YouTube API not configured');
    }

    try {
      const searchUrl = `${this.youtubeApiUrl}/search?part=snippet&q=${encodeURIComponent(query)}&type=video&maxResults=${maxResults}&key=${this.youtubeApiKey}`;
      const searchResponse = await fetch(searchUrl);
      const searchData = await searchResponse.json();

      if (!searchData.items || searchData.items.length === 0) {
        return [];
      }

      // Get video details for duration
      const videoIds = searchData.items.map((item: YouTubeSearchResult) => item.id.videoId);
      const detailsUrl = `${this.youtubeApiUrl}/videos?part=contentDetails&id=${videoIds.join(',')}&key=${this.youtubeApiKey}`;
      const detailsResponse = await fetch(detailsUrl);
      const detailsData = await detailsResponse.json();

      const tracks: ForumMusicTrack[] = [];
      for (let i = 0; i < searchData.items.length; i++) {
        const searchItem = searchData.items[i];
        const detailsItem = detailsData.items?.[i];

        const duration = detailsItem ? this.parseYouTubeDuration(detailsItem.contentDetails.duration) : 0;

        tracks.push({
          title: searchItem.snippet.title,
          url: `https://www.youtube.com/watch?v=${searchItem.id.videoId}`,
          duration,
          thumbnail: searchItem.snippet.thumbnails.default?.url ||
                    searchItem.snippet.thumbnails.medium?.url ||
                    searchItem.snippet.thumbnails.high?.url || '',
          requestedBy: '', // sera défini lors de l'ajout à la queue
          artist: searchItem.snippet.channelTitle,
          platform: 'youtube',
          metadata: {
            videoId: searchItem.id.videoId,
            publishedAt: searchItem.snippet.publishedAt,
            channelTitle: searchItem.snippet.channelTitle,
          },
        });
      }

      return tracks;
    } catch (error) {
      this.logger.error('YouTube search error:', error);
      throw new BadRequestException('Failed to search YouTube');
    }
  }

  async getMusicQueue(forumId: string, channelId: string): Promise<ForumMusicQueue | null> {
    return this.musicQueueModel.findOne({ forumId, channelId }).lean();
  }

  async createOrUpdateQueue(forumId: string, channelId: string, updates: Partial<ForumMusicQueue>): Promise<ForumMusicQueue> {
    return this.musicQueueModel.findOneAndUpdate(
      { forumId, channelId },
      { ...updates, forumId, channelId },
      { upsert: true, new: true }
    );
  }

  async addTrackToQueue(forumId: string, channelId: string, track: ForumMusicTrack): Promise<ForumMusicQueue> {
    const normalizedUrl = this.normalizeTrackUrl(String(track.url ?? '').trim());
    if (!normalizedUrl) throw new BadRequestException('Track URL is required');
    track.url = normalizedUrl;
    const urlHash = this.hashTrackUrl(normalizedUrl);
    const trackWithHash: ForumMusicTrack = {
      ...track,
      urlHash,
      metadata: {
        ...(track.metadata || {}),
        urlHash,
      },
    };

    const updated = await this.musicQueueModel.findOneAndUpdate(
      {
        forumId,
        channelId,
        [`tracks.${this.hardQueueLimit - 1}`]: { $exists: false },
        $nor: [
          { 'tracks.url': normalizedUrl },
          { 'tracks.urlHash': urlHash },
          { 'tracks.metadata.urlHash': urlHash },
        ],
      },
      {
        $setOnInsert: {
          forumId,
          channelId,
          currentIndex: 0,
          isPlaying: false,
          isPaused: false,
          volume: 1.0,
          loopMode: 'off',
          tracks: [],
        },
        $push: { tracks: trackWithHash },
      },
      { new: true, upsert: true },
    );
    if (updated) return updated;

    const existing = await this.musicQueueModel.findOne({ forumId, channelId }).lean();
    if ((existing?.tracks || []).some((t: any) => {
      const sameUrl = String(t?.url || '').trim() === normalizedUrl;
      const sameTopHash = String(t?.urlHash || '').trim() === urlHash;
      const sameHash = String(t?.metadata?.urlHash || '').trim() === urlHash;
      return sameUrl || sameTopHash || sameHash;
    })) {
      throw new BadRequestException('Track already in queue');
    }
    throw new BadRequestException('Queue is full');
  }

  async removeTrackFromQueue(forumId: string, channelId: string, trackIndex: number): Promise<ForumMusicQueue> {
    const queue = await this.musicQueueModel.findOne({ forumId, channelId });
    if (!queue) {
      throw new BadRequestException('Music queue not found');
    }

    if (trackIndex < 0 || trackIndex >= queue.tracks.length) {
      throw new BadRequestException('Invalid track index');
    }

    queue.tracks.splice(trackIndex, 1);

    // Ajuster l'index actuel si nécessaire
    if (queue.currentIndex >= queue.tracks.length && queue.tracks.length > 0) {
      queue.currentIndex = queue.tracks.length - 1;
    }

    return queue.save();
  }

  async skipTrack(forumId: string, channelId: string): Promise<ForumMusicQueue> {
    const queue = await this.musicQueueModel.findOne({ forumId, channelId });
    if (!queue) {
      throw new BadRequestException('Music queue not found');
    }

    if (queue.tracks.length === 0) {
      throw new BadRequestException('No tracks in queue');
    }

    if (queue.loopMode === 'single') {
      // Ne pas avancer, rejouer la même
    } else if (queue.loopMode === 'queue' && queue.currentIndex >= queue.tracks.length - 1) {
      // Revenir au début
      queue.currentIndex = 0;
    } else if (queue.currentIndex < queue.tracks.length - 1) {
      // Avancer à la suivante
      queue.currentIndex++;
    } else if (queue.loopMode === 'off') {
      // Fin de la queue
      queue.isPlaying = false;
    }

    return queue.save();
  }

  async setVolume(forumId: string, channelId: string, volume: number): Promise<ForumMusicQueue> {
    if (volume < 0 || volume > 2) {
      throw new BadRequestException('Volume must be between 0 and 2');
    }

    return this.musicQueueModel.findOneAndUpdate(
      { forumId, channelId },
      { volume },
      { new: true, upsert: true }
    );
  }

  async setLoopMode(forumId: string, channelId: string, loopMode: 'off' | 'single' | 'queue'): Promise<ForumMusicQueue> {
    return this.musicQueueModel.findOneAndUpdate(
      { forumId, channelId },
      { loopMode },
      { new: true, upsert: true }
    );
  }

  async clearQueue(forumId: string, channelId: string): Promise<ForumMusicQueue> {
    return this.musicQueueModel.findOneAndUpdate(
      { forumId, channelId },
      { tracks: [], currentIndex: 0, isPlaying: false, isPaused: false },
      { new: true, upsert: true }
    );
  }

  async shuffleQueue(forumId: string, channelId: string): Promise<ForumMusicQueue> {
    const queue = await this.musicQueueModel.findOne({ forumId, channelId });
    if (!queue) {
      throw new BadRequestException('Music queue not found');
    }

    // Mélanger tous les tracks sauf celui en cours
    const currentTrack = queue.tracks[queue.currentIndex];
    const otherTracks = queue.tracks.filter((_, index) => index !== queue.currentIndex);

    // Shuffle other tracks
    for (let i = otherTracks.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [otherTracks[i], otherTracks[j]] = [otherTracks[j], otherTracks[i]];
    }

    // Remettre le track actuel en première position
    queue.tracks = [currentTrack, ...otherTracks];
    queue.currentIndex = 0;

    return queue.save();
  }

  async resolveTrackStream(url: string): Promise<{ streamToken: string; title?: string; expiresIn: number }> {
    const normalized = this.normalizeTrackUrl((url || '').trim());
    if (!normalized) {
      throw new BadRequestException('Track URL is required');
    }
    const ytUrlRegex = /^https?:\/\/(www\.)?(youtube\.com\/watch\?v=[\w-]{11}(&.*)?|youtu\.be\/[\w-]{11}(\?.*)?)$/i;
    if (!ytUrlRegex.test(normalized)) {
      throw new BadRequestException('Only direct YouTube watch URLs are allowed');
    }
    if (!ytdl.validateURL(normalized)) {
      throw new BadRequestException('Only valid YouTube URLs are supported for /play');
    }

    const cacheKey = `music:resolve:${normalized}`;
    const cached = await this.redisService.get(cacheKey);
    if (cached) {
      try {
        const parsed = JSON.parse(cached) as { title?: string };
        if (parsed) {
          const streamToken = await this.createStreamToken(normalized, parsed.title);
          return { streamToken, title: parsed.title, expiresIn: 120 };
        }
      } catch (_) {}
    }

    const timeoutMs = 8000;
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new BadRequestException('Timed out while resolving stream')), timeoutMs),
    );

    try {
      const info = await Promise.race([ytdl.getInfo(normalized), timeoutPromise]);
      const format = ytdl.chooseFormat(info.formats, {
        quality: 'highestaudio',
        filter: 'audioonly',
      });
      if (!format?.url) {
        throw new BadRequestException('No audio stream found for this YouTube video');
      }
      const resolvedMeta = {
        title: info.videoDetails?.title || undefined,
      };
      await this.redisService.setEx(cacheKey, 300, JSON.stringify(resolvedMeta));
      const streamToken = await this.createStreamToken(normalized, resolvedMeta.title);
      return { streamToken, title: resolvedMeta.title, expiresIn: 120 };
    } catch (error) {
      this.logger.error('Failed to resolve YouTube audio stream', error as any);
      throw new BadRequestException('Unable to resolve YouTube audio stream');
    }
  }

  private parseYouTubeDuration(duration: string): number {
    const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
    if (!match) return 0;

    const hours = parseInt(match[1] || '0', 10);
    const minutes = parseInt(match[2] || '0', 10);
    const seconds = parseInt(match[3] || '0', 10);

    return hours * 3600 + minutes * 60 + seconds;
  }

  formatDuration(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  }

  async consumeStreamToken(token: string): Promise<{ url: string; title?: string }> {
    const normalizedToken = String(token || '').trim();
    if (!normalizedToken) {
      throw new BadRequestException('Stream token is required');
    }
    const key = `music:stream:token:${normalizedToken}`;
    const payload = await this.redisService.getDel(key);
    if (!payload) {
      throw new BadRequestException('Stream token is invalid or expired');
    }
    try {
      const parsed = JSON.parse(payload) as { url: string; title?: string };
      if (!parsed?.url) throw new Error('invalid payload');
      return parsed;
    } catch (_) {
      throw new BadRequestException('Stream token payload is invalid');
    }
  }

  async createAudioStream(url: string) {
    const info = await ytdl.getInfo(url);
    const maxLengthSeconds = 600;
    const lengthSeconds = Number(info?.videoDetails?.lengthSeconds || 0);
    if (lengthSeconds > maxLengthSeconds) {
      throw new BadRequestException('Track too long');
    }
    return ytdl.downloadFromInfo(info, {
      filter: 'audioonly',
      quality: 'highestaudio',
      highWaterMark: 1 << 25,
    });
  }

  private hashTrackUrl(url: string): string {
    return createHash('sha256').update(url.toLowerCase()).digest('hex');
  }

  private normalizeTrackUrl(rawUrl: string): string {
    const input = String(rawUrl || '').trim();
    if (!input) return '';
    const videoId = this.extractYouTubeVideoId(input);
    if (videoId) {
      return `https://www.youtube.com/watch?v=${videoId}`;
    }
    return input;
  }

  private extractYouTubeVideoId(rawUrl: string): string | null {
    try {
      const parsed = new URL(rawUrl);
      const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
      if (host === 'youtu.be') {
        const fromPath = parsed.pathname.split('/').filter(Boolean)[0] || '';
        return /^[\w-]{11}$/.test(fromPath) ? fromPath : null;
      }
      if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
        if (parsed.pathname === '/watch') {
          const v = parsed.searchParams.get('v') || '';
          return /^[\w-]{11}$/.test(v) ? v : null;
        }
        const pathParts = parsed.pathname.split('/').filter(Boolean);
        const maybeId = pathParts[pathParts.length - 1] || '';
        if ((parsed.pathname.startsWith('/shorts/') || parsed.pathname.startsWith('/embed/')) && /^[\w-]{11}$/.test(maybeId)) {
          return maybeId;
        }
      }
    } catch (_) {}
    return null;
  }

  private async createStreamToken(url: string, title?: string): Promise<string> {
    const token = randomUUID();
    const key = `music:stream:token:${token}`;
    await this.redisService.setEx(key, 120, JSON.stringify({ url, title }));
    return token;
  }
}