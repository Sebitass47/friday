'use client'

import { useCallback, useEffect, useState } from 'react'
import { pushSupported, getRegistration, getCurrentSubscription, subscribePush, unsubscribePush } from '@/lib/push'
import { getPushVapidKey, registerPushSubscription, removePushSubscription, testPushNotification } from '@/lib/api'

const b64 = (buf: ArrayBuffer | null) => (buf ? btoa(String.fromCharCode(...new Uint8Array(buf))) : '')

function subKeys(sub: PushSubscription) {
  return { endpoint: sub.endpoint, p256dh: b64(sub.getKey('p256dh')), auth: b64(sub.getKey('auth')) }
}

/**
 * Web-push state and actions shared by the sidebar and Ajustes.
 * `autoRegister` re-sends the subscription to the backend on load (it may have lost it after a
 * deploy or a failed push); only the sidebar, which is on every page, needs it.
 */
export function usePush(autoRegister = false) {
  const [subscribed, setSubscribed] = useState<boolean>(false)
  const [loading, setLoading] = useState<boolean>(false)
  const [result, setResult] = useState<string | null>(null)
  const [isIosNonPwa, setIsIosNonPwa] = useState<boolean>(false)
  const [supported, setSupported] = useState<boolean>(false)

  useEffect(() => {
    // iOS Safari outside the installed PWA can't do push
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent)
    const standalone = window.matchMedia('(display-mode: standalone)').matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true
    setIsIosNonPwa(ios && !standalone)

    if (!pushSupported()) return
    setSupported(true)
    getRegistration().then(() => getCurrentSubscription()).then(async sub => {
      setSubscribed(!!sub)
      if (sub && autoRegister) {
        try { await registerPushSubscription(subKeys(sub)) } catch { /* silent, non-critical */ }
      }
    }).catch(() => {})
  }, [autoRegister])

  const toggle = useCallback(async () => {
    if (!pushSupported()) { alert('Tu navegador no soporta notificaciones push'); return }
    setLoading(true)
    try {
      if (subscribed) {
        const sub = await getCurrentSubscription()
        if (sub) {
          await removePushSubscription(subKeys(sub))
          await unsubscribePush()
        }
        setSubscribed(false)
      } else {
        const subData = await subscribePush(await getPushVapidKey())
        if (subData) {
          await registerPushSubscription(subData)
          setSubscribed(true)
          // A welcome push so the user sees what they look like
          try {
            const res = await testPushNotification()
            if (res.delivered === 0) setResult('❌ Activadas pero la prueba no llegó — revisa permisos')
          } catch { /* silent, non-critical */ }
        }
      }
    } catch (e) { console.error('Push toggle error', e) }
    finally { setLoading(false) }
  }, [subscribed])

  const sendTest = useCallback(async () => {
    setLoading(true); setResult(null)
    try {
      const res = await testPushNotification()
      setResult(res.delivered > 0
        ? `✅ Enviada a ${res.delivered}/${res.total} dispositivo${res.total !== 1 ? 's' : ''}`
        : `❌ No se entregó (${res.total} suscripción${res.total !== 1 ? 'es' : ''})`)
    } catch (e: unknown) {
      setResult(`❌ Error: ${e instanceof Error ? e.message : 'Desconocido'}`)
    } finally {
      setLoading(false)
      setTimeout(() => setResult(null), 6000)
    }
  }, [])

  return { supported, subscribed, loading, result, isIosNonPwa, toggle, sendTest }
}
