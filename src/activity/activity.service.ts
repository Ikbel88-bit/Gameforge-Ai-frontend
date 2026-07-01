import { Injectable } from '@nestjs/common';

@Injectable()
export class ActivityService {
  async recordActivity(_params: {
    actorId: string;
    action: string;
    entityType?: string;
    entityId?: string;
    metadata?: Record<string, any>;
    isPublic?: boolean;
  }) {
    return { success: true };
  }
}

