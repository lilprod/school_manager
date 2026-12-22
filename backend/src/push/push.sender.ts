import { sendNotification, setVapidDetails } from 'web-push';

export interface PushPayload {
  title: string;
  body: string;
  /** Chemin interne ouvert au clic sur la notification. */
  url: string;
}

export interface PushTarget {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** Envoi d'une notification Web Push ; isolé pour pouvoir être remplacé dans les tests. */
export type PushSender = (target: PushTarget, payload: PushPayload) => Promise<void>;

export const PUSH_SENDER = Symbol('PUSH_SENDER');

export function createWebPushSender(vapid: { subject: string; publicKey: string; privateKey: string }): PushSender {
  setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  return async (target, payload) => {
    await sendNotification(target, JSON.stringify(payload), { TTL: 60 * 60 * 24 });
  };
}

/** Le service de push a répondu que l'abonnement n'existe plus (à supprimer). */
export function isGoneError(error: unknown): boolean {
  const status = (error as { statusCode?: number } | null)?.statusCode;
  return status === 404 || status === 410;
}

const ALLOWED_PUSH_HOSTS = [
  'fcm.googleapis.com',
  'android.googleapis.com',
  'push.services.mozilla.com',
  'notify.windows.com',
  'push.apple.com',
];

/**
 * Le serveur envoie une requête HTTP vers l'endpoint fourni par l'utilisateur :
 * sans liste blanche, un compte pourrait viser une adresse interne (SSRF).
 * Seuls les services de push des navigateurs courants sont acceptés.
 */
export function isAllowedPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.port !== '' || url.username !== '' || url.password !== '') {
    return false;
  }
  const host = url.hostname.toLowerCase();
  return ALLOWED_PUSH_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
}
