import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { AdminModule } from './admin/admin.module';
import { BillingModule } from './billing/billing.module';
import { AssetsModule } from './assets/assets.module';
import { TemplatesModule } from './templates/templates.module';
import { ProjectsModule } from './projects/projects.module';
import { AiModule } from './ai/ai.module';
import { AiGameOrchestratorModule } from './ai-game-orchestrator/ai-game-orchestrator.module';
import { CoachModule } from './coach/coach.module';
import { NotificationsModule } from './notifications/notifications.module';
import { BlockchainModule } from './blockchain/blockchain.module';
import { ForumModule } from './forum/forum.module';
import { ProofOfPlayModule } from './proof-of-play/proof-of-play.module';
import { DailyRewardsModule } from './daily-rewards/daily-rewards.module';
import { DiscoveryModule } from './discovery/discovery.module';
import { MongooseModule } from '@nestjs/mongoose';
import { ConfigModule, ConfigService } from '@nestjs/config';
import configuration from './config/configuration';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        uri: configService.get<string>('database.uri'),
        // Avoid noisy warnings in dev when indexes are re-created.
        autoIndex: false,
      }),
      inject: [ConfigService],
    }),
    AuthModule,
    UsersModule,
    AdminModule,
    BillingModule,
    AssetsModule,
    TemplatesModule,
    ProjectsModule,
    AiModule,
    AiGameOrchestratorModule,
    CoachModule,
    NotificationsModule,
    BlockchainModule,
    ForumModule,
    ProofOfPlayModule,
    DailyRewardsModule,
    DiscoveryModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
