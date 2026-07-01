import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CommonModule } from '../common/common.module';
import { BlockchainRecord, BlockchainRecordSchema } from './schemas/blockchain-record.schema';
import { BlockchainBlock, BlockchainBlockSchema } from './schemas/blockchain-block.schema';
import { UserWallet, UserWalletSchema } from './schemas/user-wallet.schema';
import { BlockchainController } from './blockchain.controller';
import { InternalBlockchainController } from './internal-blockchain.controller';
import { BlockchainService } from './blockchain.service';
import { OnchainTestnetService } from './onchain-testnet.service';
import { OnchainBadgesService } from './onchain-badges.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: BlockchainRecord.name, schema: BlockchainRecordSchema },
      { name: BlockchainBlock.name, schema: BlockchainBlockSchema },
      { name: UserWallet.name, schema: UserWalletSchema },
    ]),
    CommonModule,
  ],
  controllers: [BlockchainController, InternalBlockchainController],
  providers: [BlockchainService, OnchainTestnetService, OnchainBadgesService],
  exports: [BlockchainService, OnchainTestnetService, OnchainBadgesService],
})
export class BlockchainModule {}
