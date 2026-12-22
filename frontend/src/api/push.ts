import { api } from '../lib/api'

export async function fetchPushPublicKey(): Promise<string | null> {
  const { data } = await api.get<{ publicKey: string | null }>('/push/public-key')
  return data.publicKey
}

export async function savePushSubscription(subscription: PushSubscriptionJSON): Promise<void> {
  const { endpoint, keys } = subscription
  if (!endpoint || !keys?.p256dh || !keys.auth) {
    throw new Error('Abonnement push incomplet')
  }
  await api.post('/push/subscribe', { endpoint, p256dh: keys.p256dh, auth: keys.auth })
}

export async function deletePushSubscription(endpoint: string): Promise<void> {
  await api.delete('/push/subscribe', { data: { endpoint } })
}
