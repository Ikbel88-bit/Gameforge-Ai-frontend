import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DailyRewardsService } from './daily-rewards.service';
import { DailyRewardsController } from './daily-rewards.controller';
import { DailyRewardClaim, DailyRewardClaimSchema } from './schemas/daily-reward-claim.schema';
import { BlockchainModule } from '../blockchain/blockchain.module';
import { GoogleSheetsModule } from '../integrations/google-sheets.module';
import { CommonModule } from '../common/common.module';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: DailyRewardClaim.name, schema: DailyRewardClaimSchema }]),
    BlockchainModule,
    GoogleSheetsModule,
    CommonModule,
  ],
  controllers: [DailyRewardsController],
  providers: [DailyRewardsService],
  exports: [DailyRewardsService],
})
export class DailyRewardsModule {}
