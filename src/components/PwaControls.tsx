/// <reference types="vite-plugin-pwa/react" />
import { Download } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { usePwaInstall } from '../pwaInstall'
import { useLedger } from '../store'

export function InstallApp({ settings = false }: { settings?: boolean }) {
  const { canInstall, isInstalled, install } = usePwaInstall()
  if (canInstall) return <button className="btn primary" onClick={() => void install()}><Download size={16} /> Install App</button>
  if (!settings) return null
  return <p className="muted">{isInstalled ? 'Ember Ledger is installed.' : 'To install, use the install icon in the Chrome or Edge address bar.'}</p>
}

export function UpdateBanner() {
  const { needRefresh: [available], updateServiceWorker } = useRegisterSW({ immediate: true })
  if (!available) return null
  return <aside className="update-banner" aria-label="App update" aria-live="polite">
    <span>Update available — Refresh to apply</span>
    <button className="btn" onClick={async () => {
      await useLedger.getState().flush()
      await updateServiceWorker(true)
    }}>Refresh</button>
  </aside>
}
