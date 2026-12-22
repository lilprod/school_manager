import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { PrismaService } from '../prisma/prisma.service.js';
import { isAllowedPushEndpoint, isGoneError, type PushSender } from './push.sender.js';
import { PushService } from './push.service.js';

describe('isAllowedPushEndpoint', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/abc',
    'https://wns2-par02p.notify.windows.com/w/?token=abc',
  ])('accepte %s', (url) => {
    expect(isAllowedPushEndpoint(url)).toBe(true);
  });

  it.each([
    'http://fcm.googleapis.com/fcm/send/abc',
    'https://localhost/x',
    'https://127.0.0.1/x',
    'https://169.254.169.254/latest/meta-data',
    'https://evilfcm.googleapis.com.attacker.test/x',
    'https://fcm.googleapis.com.attacker.test/x',
    'https://fcm.googleapis.com:8443/x',
    'https://user:pass@fcm.googleapis.com/x',
    'not a url',
  ])('refuse %s', (url) => {
    expect(isAllowedPushEndpoint(url)).toBe(false);
  });
});

describe('isGoneError', () => {
  it('reconnaît 404 et 410 seulement', () => {
    expect(isGoneError({ statusCode: 410 })).toBe(true);
    expect(isGoneError({ statusCode: 404 })).toBe(true);
    expect(isGoneError({ statusCode: 500 })).toBe(false);
    expect(isGoneError(new Error('x'))).toBe(false);
    expect(isGoneError(null)).toBe(false);
  });
});

function build(subs: { id: string; userId: string; endpoint: string; p256dh: string; auth: string }[], sender?: PushSender) {
  const findMany = vi.fn(async ({ where }: { where: { userId: { in: string[] } } }) =>
    subs.filter((s) => where.userId.in.includes(s.userId)),
  );
  const del = vi.fn(async () => ({}));
  const prisma = { pushSubscription: { findMany, delete: del } } as unknown as PrismaService;
  const config = { get: () => undefined } as unknown as ConfigService;
  return { service: new PushService(prisma, config, sender), findMany, del };
}

const sub = (id: string, userId: string) => ({
  id,
  userId,
  endpoint: `https://fcm.googleapis.com/fcm/send/${id}`,
  p256dh: 'k',
  auth: 'a',
});

describe('PushService', () => {
  it('est désactivé sans clés VAPID ni envoyeur', () => {
    const { service } = build([]);
    expect(service.enabled).toBe(false);
    expect(() => service.notifyUsers(['u1'], { title: 't', body: 'b', url: '/' })).not.toThrow();
  });

  it('envoie à chaque abonnement des utilisateurs ciblés, sans doublon de destinataire', async () => {
    const sender = vi.fn<PushSender>(async () => undefined);
    const { service } = build([sub('1', 'u1'), sub('2', 'u1'), sub('3', 'u2'), sub('4', 'u3')], sender);
    service.notifyUsers(['u1', 'u1', 'u2'], { title: 't', body: 'b', url: '/messages' });
    await vi.waitFor(() => expect(sender).toHaveBeenCalledTimes(3));
    const endpoints = sender.mock.calls.map((c) => c[0].endpoint).sort();
    expect(endpoints).toEqual([1, 2, 3].map((n) => `https://fcm.googleapis.com/fcm/send/${n}`));
    expect(sender.mock.calls[0]![1]).toEqual({ title: 't', body: 'b', url: '/messages' });
  });

  it('supprime un abonnement expiré (410) mais conserve les autres erreurs', async () => {
    const sender = vi.fn<PushSender>(async (target) => {
      if (target.endpoint.endsWith('/gone')) throw { statusCode: 410 };
      if (target.endpoint.endsWith('/boom')) throw { statusCode: 500 };
    });
    const subs = [
      { ...sub('gone', 'u1'), endpoint: 'https://fcm.googleapis.com/fcm/send/gone' },
      { ...sub('boom', 'u1'), endpoint: 'https://fcm.googleapis.com/fcm/send/boom' },
    ];
    const { service, del } = build(subs, sender);
    service.notifyUsers(['u1'], { title: 't', body: 'b', url: '/' });
    await vi.waitFor(() => expect(sender).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(del).toHaveBeenCalledTimes(1));
    expect(del).toHaveBeenCalledWith({ where: { id: 'gone' } });
  });

  it("ne lève jamais d'erreur vers l'appelant si la base échoue", async () => {
    const sender = vi.fn<PushSender>(async () => undefined);
    const { service, findMany } = build([], sender);
    findMany.mockRejectedValueOnce(new Error('db down'));
    expect(() => service.notifyUsers(['u1'], { title: 't', body: 'b', url: '/' })).not.toThrow();
    await new Promise((r) => setTimeout(r, 20));
    expect(sender).not.toHaveBeenCalled();
  });
});
