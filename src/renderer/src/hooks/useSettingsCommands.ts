import type { ApiKeySaveResult, AppSettingsPatch } from '@shared/types'
import { useCallback } from 'react'
import { createRendererLogger } from '@renderer/services/RendererLogger'
import { appStore } from '@renderer/state/AppStore'
import { SettingsPersistenceQueue } from '@renderer/state/SettingsPersistenceQueue'
import { useToast } from '@renderer/ui/Toast'
import { useTranslation } from './useTranslation'

const logger = createRendererLogger('SettingsCommands')
const persistenceQueue = new SettingsPersistenceQueue()

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

export const useSettingsCommands = () => {
  const { showError, showSuccess } = useToast()
  const { t } = useTranslation()

  const saveSettings = useCallback(
    async (patch: AppSettingsPatch): Promise<void> => {
      try {
        const saved = await persistenceQueue.enqueue(patch, window.app.saveSettings)
        appStore.setSettings(saved)
        document.documentElement.lang = saved.uiLanguage
      } catch (error) {
        logger.error('Settings could not be saved.', error)
        showError(errorText(error))
      }
    },
    [showError],
  )

  const saveApiKey = useCallback(
    async (apiKey: string): Promise<ApiKeySaveResult | null> => {
      try {
        const result = await window.app.saveApiKey(apiKey)
        appStore.setApiKeyState(true, 'stored')
        appStore.setModels(result.models)
        showSuccess(t('notices.apiKeySaved'))
        return result
      } catch (error) {
        logger.error('API key could not be saved.', error)
        showError(errorText(error))
        return null
      }
    },
    [showError, showSuccess, t],
  )

  const deleteApiKey = useCallback(async (): Promise<boolean> => {
    try {
      const source = await window.app.deleteApiKey()
      appStore.setApiKeyState(source !== null, source)
      showSuccess(t('notices.apiKeyRemoved'))
      return true
    } catch (error) {
      logger.error('API key could not be removed.', error)
      showError(errorText(error))
      return false
    }
  }, [showError, showSuccess, t])

  return { deleteApiKey, saveApiKey, saveSettings }
}
