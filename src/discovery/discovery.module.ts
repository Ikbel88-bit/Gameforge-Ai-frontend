import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DiscoveryService } from './discovery.service';
import { DiscoveryController } from './discovery.controller';
import { ProjectDiscovery, ProjectDiscoverySchema } from './schemas/project-discovery.schema';
import { BlockchainModule } from '../blockchain/blockchain.module';
import { GoogleSheetsModule } from '../integrations/google-sheets.module';
import { CommonModule } from '../common/common.module';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: ProjectDiscovery.name, schema: ProjectDiscoverySchema }]),
    BlockchainModule,
    GoogleSheetsModule,
    CommonModule,
  ],
  controllers: [DiscoveryController],
  providers: [DiscoveryService],
  exports: [DiscoveryService],
})
export class DiscoveryModule {}
