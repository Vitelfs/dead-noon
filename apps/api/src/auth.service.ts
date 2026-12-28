import { createHash, randomBytes } from 'node:crypto';
import type { Credentials } from '@dead-noon/protocol';
import { ConflictException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { SESSION_DAYS } from './config.ts';
import type { User } from './generated/client.ts';
import { hashPassword, verifyPassword } from './password.ts';
import { PrismaService } from './prisma.ts';

const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const keyOf = (username: string) => username.normalize('NFKC').toLowerCase();

@Injectable()
export class AuthService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async register({ username, password }: Credentials): Promise<User> {
    try {
      return await this.prisma.user.create({
        data: { username, usernameKey: keyOf(username), passwordHash: await hashPassword(password) },
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        throw new ConflictException('Esse nome já tem dono');
      }
      throw error;
    }
  }

  async login({ username, password }: Credentials): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { usernameKey: keyOf(username) } });
    const valid = await verifyPassword(password, user?.passwordHash);
    if (!user || !valid) throw new UnauthorizedException('Nome ou senha incorretos');
    return user;
  }

  async openSession(userId: string): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    const now = Date.now();
    await this.prisma.session.deleteMany({ where: { userId, expiresAt: { lt: new Date(now) } } });
    await this.prisma.session.create({
      data: { tokenHash: digest(token), userId, expiresAt: new Date(now + SESSION_DAYS * 86_400_000) },
    });
    return token;
  }

  async closeSession(token: string | null): Promise<void> {
    if (token) await this.prisma.session.deleteMany({ where: { tokenHash: digest(token) } });
  }

  async userOf(token: string | null): Promise<User | null> {
    if (!token) return null;
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: digest(token) },
      include: { user: true },
    });
    return session && session.expiresAt > new Date() ? session.user : null;
  }
}
