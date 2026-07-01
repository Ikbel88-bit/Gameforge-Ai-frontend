import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CommonModule } from '../common/common.module';
import { AiModule } from '../ai/ai.module';
import { UsersModule } from '../users/users.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { BlockchainModule } from '../blockchain/blockchain.module';
import { GoogleSheetsModule } from '../integrations/google-sheets.module';
import { UnityTemplate, UnityTemplateSchema } from './schemas/unity-template.schema';
import { TemplateReview, TemplateReviewSchema } from './schemas/template-review.schema';
import { TemplatePurchase, TemplatePurchaseSchema } from './schemas/template-purchase.schema';
import {
  TemplatePurchaseSepolia,
  TemplatePurchaseSepoliaSchema,
} from './schemas/template-purchase-sepolia.schema';
import { UserBadgeUnlock, UserBadgeUnlockSchema } from '../proof-of-play/schemas/user-badge-unlock.schema';
import { TemplateStorageService } from './template-storage.service';
import { TemplateOllamaService } from './template-ollama.service';
import { TemplatesController } from './templates.controller';
import { TemplatesService } from './templates.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: UnityTemplate.name, schema: UnityTemplateSchema },
      { name: TemplateReview.name, schema: TemplateReviewSchema },
      { name: TemplatePurchase.name, schema: TemplatePurchaseSchema },
      { name: TemplatePurchaseSepolia.name, schema: TemplatePurchaseSepoliaSchema },
      { name: UserBadgeUnlock.name, schema: UserBadgeUnlockSchema },
    ]),
    CommonModule,
    AiModule,
    UsersModule,
    NotificationsModule,
    BlockchainModule,
    GoogleSheetsModule,
  ],
  controllers: [TemplatesController],
  providers: [TemplatesService, TemplateStorageService, TemplateOllamaService],
  exports: [TemplatesService, TemplateStorageService],
})
export class TemplatesModule {}
