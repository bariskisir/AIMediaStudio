import type { GenerateRequest, SessionDocument } from '@shared/types'
import { useCallback } from 'react'
import { createRendererLogger } from '@renderer/services/RendererLogger'
import { appStore } from '@renderer/state/AppStore'
import { useAppSelector } from '@renderer/state/useAppStore'
import { useToast } from '@renderer/ui/Toast'
import { toSessionSummary } from '@renderer/utils/formatters'
import { useTranslation } from './useTranslation'

const logger = createRendererLogger('GenerationCommands')

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

export const useGenerationCommands = () => {
  const submitting = useAppSelector((state) => state.submitting)
  const { showError } = useToast()
  const { t } = useTranslation()

  const generate = useCallback(
    async (request: GenerateRequest): Promise<boolean> => {
      appStore.setSubmitting(true)
      try {
        const document: SessionDocument = await window.app.generate(request)
        appStore.replaceSessionSummary(toSessionSummary(document))
        appStore.setCurrentSession(document)
        return true
      } catch (error) {
        logger.error('Generation could not be started.', error)
        showError(errorText(error) || t('errors.generic'))
        return false
      } finally {
        appStore.setSubmitting(false)
      }
    },
    [showError, t],
  )

  const saveMedia = useCallback(
    async (sessionId: string, assetId: string): Promise<void> => {
      try {
        await window.app.saveMedia(sessionId, assetId)
      } catch (error) {
        logger.error('Generated media could not be saved.', error)
        showError(errorText(error))
      }
    },
    [showError],
  )

  const showInFolder = useCallback(
    async (sessionId: string, assetId: string): Promise<void> => {
      try {
        await window.app.showMediaInFolder(sessionId, assetId)
      } catch (error) {
        logger.error('Generated media folder could not be opened.', error)
        showError(errorText(error))
      }
    },
    [showError],
  )

  const copyText = useCallback(
    async (text: string): Promise<void> => {
      try {
        await window.app.copyText(text)
      } catch (error) {
        logger.error('Text could not be copied.', error)
        showError(t('errors.generic'))
      }
    },
    [showError, t],
  )

  return { copyText, generate, saveMedia, showInFolder, submitting }
}
