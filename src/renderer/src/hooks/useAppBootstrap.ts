import { useEffect, useRef } from 'react'
import { translate } from '@renderer/i18n'
import { createRendererLogger } from '@renderer/services/RendererLogger'
import { appStore } from '@renderer/state/AppStore'
import { useAppSelector } from '@renderer/state/useAppStore'
import { useToast } from '@renderer/ui/Toast'

const logger = createRendererLogger('AppBootstrap')

export const useAppBootstrap = (): void => {
  const initialized = useAppSelector((state) => state.initialized)
  const sessionsSidebarOpen = useAppSelector((state) => state.sessionsSidebarOpen)
  const sessionsSidebarWidth = useAppSelector((state) => state.sessionsSidebarWidth)
  const toast = useToast()
  const toastRef = useRef(toast)

  useEffect(() => {
    toastRef.current = toast
  }, [toast])

  useEffect(() => {
    if (!initialized) return
    void window.app
      .setSidebarState({
        open: sessionsSidebarOpen,
        width: sessionsSidebarWidth,
      })
      .catch((error: unknown) => {
        logger.warn('Sessions sidebar state could not be persisted.', error)
      })
  }, [initialized, sessionsSidebarOpen, sessionsSidebarWidth])

  useEffect(() => {
    let active = true

    const cleanup = [
      window.app.onSessionUpdated((event) => appStore.applySessionUpdated(event)),
      window.app.onUpdateState((event) => appStore.setUpdateState(event)),
      window.app.onSettingsOpenRequested(() => appStore.setPage('settings')),
      window.app.onError((event) => {
        logger.error('Main process reported an application error.', event.message)
        const locale = appStore.getState().settings.uiLanguage
        toastRef.current.showError(
          translate(locale, 'errors.runtimeDetails', { details: event.message }),
        )
      }),
    ]

    void window.app
      .bootstrap()
      .then((payload) => {
        if (!active) return
        appStore.hydrate(payload)
        document.documentElement.lang = payload.settings.uiLanguage
      })
      .catch((error: unknown) => {
        logger.error('Renderer bootstrap failed.', error)
        toastRef.current.showError(translate('en', 'errors.generic'))
      })

    return () => {
      active = false
      cleanup.forEach((unsubscribe) => {
        unsubscribe()
      })
    }
  }, [])
}
