'use client'

import { useEffect, useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import Sidebar from './Sidebar'
import { useSidebar } from './SidebarContext'
import AmbientGlow from './AmbientGlow'
import AssistantFab from '../AssistantSheet'
import Tour from '../Tour'
import { AUTHED_EVENT } from '../ThemeProvider'

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const [ready, setReady] = useState(false)
  const { open } = useSidebar()

  useEffect(() => {
    const tok = localStorage.getItem('token')
    if (!tok) {
      router.push('/login')
    } else {
      setReady(true)
      window.dispatchEvent(new Event(AUTHED_EVENT))
    }
  }, [router])

  if (!ready) {
    return (
      <div className="flex h-screen items-center justify-center bg-(--page)">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-black/20 dark:border-white/20 border-t-black dark:border-t-white" />
      </div>
    )
  }

  return (
    <div className="relative isolate flex min-h-screen bg-(--page)">
      <AmbientGlow />
      <Sidebar />
      <main className={`flex-1 min-w-0 p-4 sm:p-6 lg:p-8 pt-16 sm:pt-16 ${open ? 'lg:pt-8' : 'lg:pt-16'} transition-all duration-300 ${open ? 'lg:ml-60' : 'lg:ml-0'}`}>
        {children}
      </main>
      {pathname !== '/estadisticas' && <AssistantFab />}
      <Tour />
    </div>
  )
}
