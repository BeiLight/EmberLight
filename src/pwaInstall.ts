import { create } from 'zustand'

type InstallPromptEvent = Event & { prompt: () => Promise<unknown> }
const displayMode = window.matchMedia('(display-mode: standalone)')
const useInstallState = create(() => ({
  prompt: null as InstallPromptEvent | null,
  standalone: displayMode.matches,
  installed: false,
}))

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  useInstallState.setState({ prompt: event as InstallPromptEvent })
})
window.addEventListener('appinstalled', () => useInstallState.setState({ installed: true, prompt: null }))
displayMode.addEventListener('change', ({ matches }) => useInstallState.setState({ standalone: matches }))

export function usePwaInstall() {
  const { prompt, installed, standalone } = useInstallState()
  const isInstalled = installed || standalone
  return {
    isInstalled,
    canInstall: !isInstalled && !!prompt,
    async install() {
      const { prompt, installed, standalone } = useInstallState.getState()
      if (!prompt || installed || standalone) return
      useInstallState.setState({ prompt: null })
      await prompt.prompt()
    },
  }
}
