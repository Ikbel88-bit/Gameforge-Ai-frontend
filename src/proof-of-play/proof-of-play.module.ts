import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CommonModule } from '../common/common.module';
import { UsersModule } from '../users/users.module';
import { BlockchainModule } from '../blockchain/blockchain.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { GoogleSheetsModule } from '../integrations/google-sheets.module';
import { ProofOfPlayController } from './proof-of-play.controller';
import { ProofOfPlayService } from './proof-of-play.service';
import { ProofOfPlayRun, ProofOfPlayRunSchema } from './schemas/proof-of-play-run.schema';
import { UserBadgeUnlock, UserBadgeUnlockSchema } from './schemas/user-badge-unlock.schema';
import { BadgeGift, BadgeGiftSchema } from './schemas/badge-gift.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ProofOfPlayRun.name, schema: ProofOfPlayRunSchema },
      { name: UserBadgeUnlock.name, schema: UserBadgeUnlockSchema },
      { name: BadgeGift.name, schema: BadgeGiftSchema },
    ]),
    CommonModule,
    UsersModule,
    BlockchainModule,
    NotificationsModule,
    GoogleSheetsModule,
  ],
  controllers: [ProofOfPlayController],
  providers: [ProofOfPlayService],
})
export class ProofOfPlayModule {}
