import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';
import { Plan, PlanSchema } from './schemas/plan.schema';
import { Subscription, SubscriptionSchema } from './schemas/subscription.schema';
import { User, UserSchema } from '../users/entities/user.entity';
import { CommonModule } from '../common/common.module';
import { UnityTemplate, UnityTemplateSchema } from '../templates/schemas/unity-template.schema';
import { PurchaseLogEntry, PurchaseLogEntrySchema } from './schemas/purchase-log-entry.schema';
import { Feuille1Entry, Feuille1EntrySchema } from '../admin/schemas/feuille1-entry.schema';
import { GoogleSheetsModule } from '../integrations/google-sheets.module';
import { TemplatesModule } from '../templates/templates.module';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Plan.name, schema: PlanSchema },
      { name: Subscription.name, schema: SubscriptionSchema },
      { name: User.name, schema: UserSchema },
      { name: UnityTemplate.name, schema: UnityTemplateSchema },
      { name: PurchaseLogEntry.name, schema: PurchaseLogEntrySchema },
      { name: Feuille1Entry.name, schema: Feuille1EntrySchema },
    ]),
    CommonModule,
    GoogleSheetsModule,
    TemplatesModule,
  ],
  controllers: [BillingController],
  providers: [BillingService],
  exports: [BillingService],
})
export class BillingModule {}
