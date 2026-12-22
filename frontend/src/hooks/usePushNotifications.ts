import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'
import { fetchPushPublicKey } from '../api/push'
import { disablePush, enablePush, isPushSubscribed, pushSupported } from '../lib/push'

export type PushState = 'unavailable' | 'denied' | 'off' | 'on'

export function usePushNotifications() {
  const supported = pushSupported()
  const key = useQuery({
    queryKey: ['push', 'public-key'],
    queryFn: fetchPushPublicKey,
    enabled: supported,
    staleTime: Infinity,
    retry: false,
  })
  const [subscribed, setSubscribed] = useState(false)
  const [denied, setDenied] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!supported) return
    void isPushSubscribed().then(setSubscribed)
  }, [supported])

  // L'API Permissions est la référence (et prévient si l'utilisateur change d'avis
  // dans les réglages) ; `Notification.permission` sert de repli.
  useEffect(() => {
    if (!supported) return
    let status: PermissionStatus | undefined
    const fallback = () => setDenied(Notification.permission === 'denied')
    if (!navigator.permissions) {
      fallback()
      return
    }
    navigator.permissions
      .query({ name: 'notifications' })
      .then((s) => {
        status = s
        const update = () => setDenied(s.state === 'denied')
        update()
        s.onchange = update
      })
      .catch(fallback)
    return () => {
      if (status) status.onchange = null
    }
  }, [supported])

  const toggle = useCallback(async () => {
    if (busy) return
    setBusy(true)
    try {
      if (subscribed) {
        await disablePush({ server: true })
        setSubscribed(false)
      } else if (key.data) {
        const result = await enablePush(key.data)
        setSubscribed(result === 'subscribed')
        setDenied(result === 'denied')
      }
    } catch {
      // l'état affiché reflète l'abonnement réel au prochain rendu
      setSubscribed(await isPushSubscribed())
    } finally {
      setBusy(false)
    }
  }, [busy, subscribed, key.data])

  const state: PushState =
    !supported || !key.data ? 'unavailable' : denied ? 'denied' : subscribed ? 'on' : 'off'
  return { state, busy, toggle }
}
