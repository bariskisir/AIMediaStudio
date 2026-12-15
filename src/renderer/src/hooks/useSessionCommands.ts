import { useCallback } from 'react'
import { createRendererLogger } from '@renderer/services/RendererLogger'
import { appStore } from '@renderer/state/AppStore'
import { useAppSelector } from '@renderer/state/useAppStore'
import { useToast } from '@renderer/ui/Toast'
import { toSessionSummary } from '@renderer/utils/formatters'
import { useTranslation } from './useTranslation'

const logger = createRendererLogger('SessionCommands')

export const useSessionCommands = () => {
  const sessions = useAppSelector((state) => state.sessions)
  const currentSessionId = useAppSelector((state) => state.currentSession?.id ?? null)
  const { showError, showSuccess } = useToast()
  const { t } = useTranslation()

  const openSession = useCallback(
    async (id: string): Promise<void> => {
      try {
        appStore.setCurrentSession(await window.app.getSession(id))
      } catch (error) {
        logger.error('Session could not be loaded.', error)
        showError(t('errors.generic'))
      }
    },
    [showError, t],
  )

  const createSession = useCallback(async (): Promise<void> => {
    try {
      const document = await window.app.createSession()
      appStore.addSessionSummary(toSessionSummary(document))
      appStore.setCurrentSession(document)
    } catch (error) {
      logger.error('Session workspace could not be created.', error)
      showError(t('errors.generic'))
    }
  }, [showError, t])

  const renameSession = useCallback(
    async (id: string, title: string): Promise<boolean> => {
      try {
        const document = await window.app.renameSession(id, title)
        appStore.replaceSessionSummary(toSessionSummary(document))
        appStore.setCurrentSession(
          appStore.getState().currentSession?.id === id
            ? document
            : appStore.getState().currentSession,
        )
        return true
      } catch (error) {
        logger.error('Session could not be renamed.', error)
        showError(t('errors.generic'))
        return false
      }
    },
    [showError, t],
  )

  const deleteSession = useCallback(
    async (id: string): Promise<void> => {
      try {
        const result = await window.app.deleteSession(id)
        if (!result.deleted) return
        appStore.removeSessionSummary(id)
        if (result.replacement) appStore.addSessionSummary(toSessionSummary(result.replacement))
        if (currentSessionId !== id) return
        if (result.replacement) {
          appStore.setCurrentSession(result.replacement)
          return
        }
        const next = appStore.getState().sessions[0]
        appStore.setCurrentSession(next ? await window.app.getSession(next.id) : null)
      } catch (error) {
        logger.error('Session could not be deleted.', error)
        showError(t('errors.generic'))
      }
    },
    [currentSessionId, showError, t],
  )

  const exportSession = useCallback(
    async (id: string): Promise<void> => {
      try {
        const exported = await window.app.exportSession(id)
        if (exported) showSuccess(t('notices.exported'))
      } catch (error) {
        logger.error('Session metadata could not be exported.', error)
        showError(t('errors.generic'))
      }
    },
    [showError, showSuccess, t],
  )

  return {
    createSession,
    deleteSession,
    exportSession,
    openSession,
    renameSession,
    sessions,
  }
}
