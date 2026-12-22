import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  createWebPushSender,
  isGoneError,
  PUSH_SENDER,
  type PushPayload,
  type PushSender,
} from './push.sender.js';

function describeError(error: unknown): string {
  const e = error as { statusCode?: number; message?: string } | null;
  return e?.statusCode ? `HTTP ${e.statusCode}` : (e?.message ?? String(error));
}

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private readonly sender: PushSender | null;
  readonly publicKey: string | null;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
    @Optional() @Inject(PUSH_SENDER) sender?: PushSender,
  ) {
    const publicKey = config.get<string>('VAPID_PUBLIC_KEY');
    const privateKey = config.get<string>('VAPID_PRIVATE_KEY');
    const subject = config.get<string>('VAPID_SUBJECT') ?? 'mailto:admin@example.com';
    this.publicKey = publicKey || null;
    if (sender) {
      this.sender = sender;
    } else if (publicKey && privateKey) {
      this.sender = createWebPushSender({ subject, publicKey, privateKey });
    } else {
      this.sender = null;
      this.logger.warn('VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY absents : notifications push désactivées.');
    }
  }

  get enabled(): boolean {
    return this.sender !== null;
  }

  async subscribe(userId: string, sub: { endpoint: string; p256dh: string; auth: string }) {
    // Un même navigateur peut changer d'utilisateur : l'abonnement suit le dernier connecté.
    await this.prisma.pushSubscription.upsert({
      where: { endpoint: sub.endpoint },
      create: { userId, ...sub },
      update: { userId, p256dh: sub.p256dh, auth: sub.auth },
    });
  }

  async unsubscribe(userId: string, endpoint: string) {
    await this.prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
  }

  /**
   * Envoie une notification à chacun des utilisateurs (en tâche de fond : une
   * panne du service de push ne doit jamais faire échouer l'action métier).
   */
  notifyUsers(userIds: string[], payload: PushPayload): void {
    if (!this.sender || userIds.length === 0) {
      return;
    }
    void this.deliver(this.sender, userIds, payload).catch((error: unknown) => {
      this.logger.error(`Échec d'envoi push : ${describeError(error)}`);
    });
  }

  private async deliver(sender: PushSender, userIds: string[], payload: PushPayload) {
    const subscriptions = await this.prisma.pushSubscription.findMany({
      where: { userId: { in: [...new Set(userIds)] } },
    });
    await Promise.all(
      subscriptions.map(async (s) => {
        try {
          await sender({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload);
        } catch (error) {
          if (isGoneError(error)) {
            await this.prisma.pushSubscription.delete({ where: { id: s.id } }).catch(() => undefined);
          } else {
            this.logger.warn(`Push refusé par ${new URL(s.endpoint).host} : ${describeError(error)}`);
          }
        }
      }),
    );
  }
}
