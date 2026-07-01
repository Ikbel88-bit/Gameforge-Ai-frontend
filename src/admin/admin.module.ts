import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AdminController } from './admin.controller';
import { InternalDashboardController } from './internal-dashboard.controller';
import { CommonModule } from '../common/common.module';
import { UsersModule } from '../users/users.module';
import { BlockchainModule } from '../blockchain/blockchain.module';
import { BillingModule } from '../billing/billing.module';
import { N8nSheetSnapshot, N8nSheetSnapshotSchema } from './schemas/n8n-sheet-snapshot.schema';
import { Feuille1Entry, Feuille1EntrySchema } from './schemas/feuille1-entry.schema';
import { AdminSnapshotService } from './admin-snapshot.service';
import { Feuille1Service } from './feuille1.service';

@Module({
  imports: [
    CommonModule,
    UsersModule,
    BlockchainModule,
    BillingModule,
    MongooseModule.forFeature([
      { name: N8nSheetSnapshot.name, schema: N8nSheetSnapshotSchema },
      { name: Feuille1Entry.name, schema: Feuille1EntrySchema },
    ]),
  ],
  controllers: [AdminController, InternalDashboardController],
  providers: [AdminSnapshotService, Feuille1Service],
})
export class AdminModule {}
