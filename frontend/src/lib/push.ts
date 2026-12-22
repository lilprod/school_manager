import { deletePushSubscription, savePushSubscription } from '../api/push'

export function pushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null
  const registration = await navigator.serviceWorker.getRegistration()
  return registration ? registration.pushManager.getSubscription() : null
}

export async function isPushSubscribed(): Promise<boolean> {
  return (await currentSubscription()) !== null
}

function urlBase64ToUint8Array(value: string): Uint8Array<ArrayBuffer> {
  const padded = value + '='.repeat((4 - (value.length % 4)) % 4)
  const raw = atob(padded.replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i)
  return bytes
}

/** Demande l'autorisation, abonne cet appareil et enregistre l'abonnement côté serveur. */
export async function enablePush(publicKey: string): Promise<'subscribed' | 'denied'> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return 'denied'
  const registration = await navigator.serviceWorker.ready
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    }))
  await savePushSubscription(subscription.toJSON())
  return 'subscribed'
}

/**
 * Désabonne cet appareil. À la déconnexion, `server: true` supprime aussi
 * l'abonnement côté serveur ; si la session a expiré (`server: false`), le
 * désabonnement local suffit : le service de push répondra « expiré » et le
 * serveur supprimera l'abonnement à son prochain envoi.
 */
export async function disablePush({ server }: { server: boolean }): Promise<void> {
  const subscription = await currentSubscription()
  if (!subscription) return
  if (server) {
    await deletePushSubscription(subscription.endpoint).catch(() => undefined)
  }
  await subscription.unsubscribe().catch(() => undefined)
}
