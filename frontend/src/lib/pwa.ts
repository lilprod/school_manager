import { useEffect, useState } from 'react'

const API_CACHE = 'api-reportcard'

/** Enregistre le service worker (production uniquement, HTTPS ou localhost). */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined)
  })
}

/** Vide les données d'API conservées hors ligne (à appeler à la déconnexion). */
export async function clearOfflineCache() {
  try {
    if ('caches' in window) await caches.delete(API_CACHE)
  } catch {
    // le cache peut être indisponible (navigation privée) : rien à vider
  }
}

export function useOnlineStatus() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  return online
}

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
}

/** Expose l'invite d'installation quand le navigateur la propose (Chrome/Android). */
export function useInstallPrompt() {
  const [event, setEvent] = useState<InstallPromptEvent | null>(null)
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setEvent(e as InstallPromptEvent)
    }
    const onInstalled = () => setEvent(null)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])
  const install = async () => {
    if (!event) return
    await event.prompt()
    setEvent(null)
  }
  return event ? install : null
}
