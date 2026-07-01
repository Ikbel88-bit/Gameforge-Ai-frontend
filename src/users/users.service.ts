import { Injectable, ConflictException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from './entities/user.entity';
import * as bcrypt from 'bcrypt';

@Injectable()
export class UsersService {
  constructor(@InjectModel(User.name) private userModel: Model<UserDocument>) {}

  async create(userData: any): Promise<UserDocument> {
    const { email, username, password } = userData;
    
    const existingUser = await this.userModel.findOne({
      $or: [{ email }, { username }]
    });
    
    if (existingUser) {
      if (existingUser.email === email) {
        throw new ConflictException('User with this email already exists');
      }
      if (existingUser.username === username) {
        throw new ConflictException('Username already taken');
      }
    }

    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    const newUser = new this.userModel({
      email,
      username,
      password: hashedPassword,
    });

    return newUser.save();
  }

  async findOne(email: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ email }).exec();
  }

  async findById(id: string): Promise<UserDocument | null> {
    return this.userModel.findById(id).exec();
  }

  async validatePassword(plainPassword: string, hashedPassword: string): Promise<boolean> {
    return bcrypt.compare(plainPassword, hashedPassword);
  }

  async getUserProfile(userId: string): Promise<UserDocument> {
    const user = await this.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  async updateProfile(userId: string, updateData: any): Promise<UserDocument> {
    const user = await this.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (updateData.username) {
      const existingUser = await this.userModel.findOne({
        username: updateData.username,
        _id: { $ne: userId },
      });
      
      if (existingUser) {
        throw new ConflictException('Username already taken');
      }
    }

    Object.assign(user, updateData);
    return user.save();
  }

  async deleteAccount(userId: string): Promise<void> {
    const user = await this.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    await this.userModel.findByIdAndDelete(userId);
  }

  /** Admin dashboard: paginated user list (no passwords). */
  async listForAdmin(params: { skip?: number; limit?: number; q?: string }) {
    const skip = Math.max(0, Math.floor(params.skip ?? 0));
    const limit = Math.min(100, Math.max(1, Math.floor(params.limit ?? 20)));
    const q = (params.q || '').trim();
    const filter: Record<string, unknown> = {};
    if (q) {
      const esc = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { username: new RegExp(esc, 'i') },
        { email: new RegExp(esc, 'i') },
        { fullName: new RegExp(esc, 'i') },
      ];
    }
    const projection = {
      password: 0,
      emailVerificationToken: 0,
      passwordResetToken: 0,
    } as const;
    const [items, total] = await Promise.all([
      this.userModel
        .find(filter)
        .select(projection)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      this.userModel.countDocuments(filter),
    ]);
    const mapped = items.map((u: any) => ({
      id: u._id?.toString(),
      username: u.username,
      email: u.email,
      fullName: u.fullName || '',
      avatar: u.avatar || '',
      role: u.role,
      createdAt: u.createdAt,
    }));
    return { success: true, data: { items: mapped, total, skip, limit } };
  }

  async listUserIdsByRoles(roles: string[]) {
    const normalized = Array.isArray(roles)
      ? roles
          .map((r) => String(r || '').trim().toLowerCase())
          .filter(Boolean)
      : [];

    if (!normalized.length) return [];

    const items = await this.userModel
      .find({ role: { $in: normalized }, isActive: true })
      .select({ _id: 1 })
      .lean();

    return items.map((u: any) => u._id?.toString()).filter(Boolean);
  }

  /** Lightweight user search for gifting UI (JWT user-facing). */
  async searchForGift(q: string, limit = 20) {
    const term = String(q || '').trim();
    if (!term) return { success: true, data: { items: [] } };
    const l = Math.min(50, Math.max(1, Math.floor(limit)));
    const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const filter: Record<string, unknown> = {
      isActive: true,
      $or: [
        { username: new RegExp(esc, 'i') },
        { fullName: new RegExp(esc, 'i') },
        { email: new RegExp(esc, 'i') },
      ],
    };
    const items = await this.userModel
      .find(filter)
      .select({ username: 1, fullName: 1, email: 1, avatar: 1, role: 1 })
      .sort({ username: 1 })
      .limit(l)
      .lean();
    return {
      success: true,
      data: {
        items: items.map((u: any) => ({
          id: String(u._id),
          username: u.username || '',
          fullName: u.fullName || '',
          email: u.email || '',
          avatar: u.avatar || '',
          role: u.role || 'user',
        })),
      },
    };
  }
}
