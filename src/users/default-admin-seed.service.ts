import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { User, UserDocument } from './entities/user.entity';

const DEFAULT_ADMIN_EMAIL = 'admin@example.com';
const DEFAULT_ADMIN_PASSWORD = 'admin123!';
const DEFAULT_ADMIN_USERNAME = 'admin';

@Injectable()
export class DefaultAdminSeedService implements OnModuleInit {
  private readonly logger = new Logger(DefaultAdminSeedService.name);

  constructor(
    private readonly configService: ConfigService,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
  ) {}

  async onModuleInit() {
    const enabled = this.configService.get<boolean>('seedDefaultAdmin');
    if (!enabled) {
      this.logger.log('Default admin seed skipped (SEED_DEFAULT_ADMIN=false)');
      return;
    }

    const existing = await this.userModel.findOne({ email: DEFAULT_ADMIN_EMAIL }).lean();
    if (existing) {
      return;
    }

    let username = DEFAULT_ADMIN_USERNAME;
    const taken = await this.userModel.findOne({ username }).lean();
    if (taken) {
      username = 'gameforge_admin';
    }

    const saltRounds = 12;
    const password = await bcrypt.hash(DEFAULT_ADMIN_PASSWORD, saltRounds);

    await this.userModel.create({
      email: DEFAULT_ADMIN_EMAIL,
      username,
      password,
      role: 'admin',
      fullName: 'Administrator',
      isEmailVerified: true,
      isActive: true,
    });

    this.logger.warn(
      `Default admin created: ${DEFAULT_ADMIN_EMAIL} / ${DEFAULT_ADMIN_PASSWORD} (username: ${username}) — change password in production; set SEED_DEFAULT_ADMIN=false to disable seeding`,
    );
  }
}
