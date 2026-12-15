import {
  getDisplayPrice,
  IMAGE_QUALITIES,
  MEDIA_KINDS,
  OPENROUTER_KEYS_URL,
} from '@shared/openrouter'
import { createSpeechLanguageOptions } from '@shared/speech'
import type { AppSettingsPatch, ApiBalance, MediaKind } from '@shared/types'
import { CircleCheck, ExternalLink, KeyRound, RefreshCw, Save } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useDesktopCommands } from '@renderer/hooks/useDesktopCommands'
import { useSettingsCommands } from '@renderer/hooks/useSettingsCommands'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { appStore } from '@renderer/state/AppStore'
import { useAppSelector } from '@renderer/state/useAppStore'
import { Button } from '@renderer/ui/Button'
import { AlertBanner, SettingLabel, Tag } from '@renderer/ui/Feedback'
import { DecimalField, SecretField, StepperField, TextField } from '@renderer/ui/Fields'
import { SegmentedControl } from '@renderer/ui/SegmentedControl'
import { SelectField } from '@renderer/ui/SelectField'
import { Switch } from '@renderer/ui/Switch'
import { useToast } from '@renderer/ui/Toast'
import { formatModelPrice } from '@renderer/utils/formatters'
import {
  createCompatibleModelPatch,
  getCapabilityRange,
  getCapabilityValues,
  getTtsResponseFormats,
  sortModelsByOutputPrice,
} from '@renderer/utils/modelSettings'
import styles from '../SettingsPage.module.css'

interface MediaSectionProps {
  onSettingsChange: (patch: AppSettingsPatch) => Promise<void>
}

const formatBalance = (balance: ApiBalance[], locale: string): string =>
  balance
    .map(({ amount, units }) => {
      try {
        return new Intl.NumberFormat(locale, { style: 'currency', currency: units }).format(amount)
      } catch {
        return `${amount.toLocaleString(locale)} ${units}`
      }
    })
    .join(', ')

export const MediaSection = ({ onSettingsChange }: MediaSectionProps): React.JSX.Element => {
  const settings = useAppSelector((state) => state.settings)
  const models = useAppSelector((state) => state.models)
  const hasApiKey = useAppSelector((state) => state.hasApiKey)
  const apiKeySource = useAppSelector((state) => state.apiKeySource)
  const desktop = useDesktopCommands()
  const commands = useSettingsCommands()
  const toast = useToast()
  const { t } = useTranslation()
  const [kind, setKind] = useState<MediaKind>(settings.generationMode)
  const [apiKey, setApiKey] = useState('')
  const [savingKey, setSavingKey] = useState(false)
  const [balance, setBalance] = useState<ApiBalance[]>([])
  const [refreshingModels, setRefreshingModels] = useState(false)
  const environmentManaged = apiKeySource === 'environment'
  const kindModels = useMemo(() => sortModelsByOutputPrice(models[kind]), [kind, models])
  const modeSettings = settings[kind].providers.openrouter
  const selectedModel =
    kindModels.find((candidate) => candidate.id === modeSettings.modelId) ?? kindModels[0]
  const balanceText = formatBalance(balance, settings.uiLanguage)
  const languageOptions = useMemo(
    () => createSpeechLanguageOptions(settings.uiLanguage),
    [settings.uiLanguage],
  )
  const modelOptions = useMemo(
    () =>
      kindModels.map((model) => ({
        value: model.id,
        label: model.name,
        searchText: `${model.name} ${model.id}`,
        price: formatModelPrice(getDisplayPrice(model), t),
      })),
    [kindModels, t],
  )

  useEffect(() => {
    if (!hasApiKey) {
      setBalance([])
      return
    }
    let active = true
    void window.app
      .getApiBalance()
      .then((next) => {
        if (active) setBalance(next)
      })
      .catch(() => {
        if (active) setBalance([])
      })
    return () => {
      active = false
    }
  }, [hasApiKey])

  useEffect(() => {
    if (!selectedModel || selectedModel.id === modeSettings.modelId) return
    void onSettingsChange(createCompatibleModelPatch(kind, selectedModel, settings))
  }, [kind, modeSettings.modelId, onSettingsChange, selectedModel, settings])

  const saveOption = (patch: Record<string, unknown>): void => {
    void onSettingsChange({ [kind]: { providers: { openrouter: patch } } } as AppSettingsPatch)
  }

  const saveCredential = async (): Promise<void> => {
    if (!apiKey.trim()) return
    setSavingKey(true)
    const result = await commands.saveApiKey(apiKey.trim())
    setSavingKey(false)
    if (result) {
      setApiKey('')
      setBalance(result.balance)
    }
  }

  const deleteCredential = async (): Promise<void> => {
    if (await commands.deleteApiKey()) setApiKey('')
  }

  const refreshBalance = async (): Promise<void> => {
    try {
      setBalance(await window.app.getApiBalance())
    } catch {
      setBalance([])
    }
  }

  const refreshModels = async (): Promise<void> => {
    setRefreshingModels(true)
    try {
      const next = await window.app.getModels(kind, true)
      appStore.replaceModels(kind, next)
      toast.showSuccess(t('notices.modelsRefreshed'))
    } catch {
      toast.showError(t('errors.generic'))
    } finally {
      setRefreshingModels(false)
    }
  }

  const changeModel = async (modelId: string): Promise<void> => {
    const model = kindModels.find((candidate) => candidate.id === modelId)
    if (model) await onSettingsChange(createCompatibleModelPatch(kind, model, settings))
  }

  const image = settings.image.providers.openrouter
  const video = settings.video.providers.openrouter
  const tts = settings.tts.providers.openrouter
  const stt = settings.stt.providers.openrouter
  const imageCountRange = getCapabilityRange(selectedModel, 'n', { min: 1, max: 10 })
  const ttsResponseFormats = getTtsResponseFormats(selectedModel)
  const ttsSpeedRange = getCapabilityRange(selectedModel, 'speed', { min: 0.25, max: 4 })
  const kindLabel = t(`modes.${kind}`)

  const renderImageDefaults = (): React.JSX.Element => (
    <>
      {selectedModel?.capabilities.aspect_ratio && (
        <div className={styles.row}>
          <SettingLabel
            title={t('settings.mediaSection.aspectRatio')}
            description={t('settings.mediaSection.aspectRatioDescription')}
          />
          <div className={styles.control}>
            <SelectField
              value={image.aspectRatio}
              ariaLabel={t('settings.mediaSection.aspectRatio')}
              options={getCapabilityValues(selectedModel, 'aspect_ratio').map((value) => ({
                value,
                label: value,
              }))}
              onChange={(aspectRatio) => saveOption({ aspectRatio })}
            />
          </div>
        </div>
      )}
      {selectedModel?.capabilities.resolution && (
        <div className={styles.row}>
          <SettingLabel
            title={t('settings.mediaSection.resolution')}
            description={t('settings.mediaSection.resolutionImageDescription')}
          />
          <div className={styles.control}>
            <SelectField
              value={image.resolution}
              ariaLabel={t('settings.mediaSection.resolution')}
              options={getCapabilityValues(selectedModel, 'resolution').map((value) => ({
                value,
                label: value,
              }))}
              onChange={(resolution) => saveOption({ resolution })}
            />
          </div>
        </div>
      )}
      {selectedModel?.capabilities.quality && (
        <div className={styles.row}>
          <SettingLabel
            title={t('settings.mediaSection.quality')}
            description={t('settings.mediaSection.qualityDescription')}
          />
          <div className={styles.control}>
            <SelectField
              value={image.quality}
              ariaLabel={t('settings.mediaSection.quality')}
              options={getCapabilityValues(selectedModel, 'quality', [...IMAGE_QUALITIES]).map(
                (value) => ({ value: value as typeof image.quality, label: value }),
              )}
              onChange={(quality) => saveOption({ quality })}
            />
          </div>
        </div>
      )}
      {selectedModel?.capabilities.output_format && (
        <div className={styles.row}>
          <SettingLabel
            title={t('settings.mediaSection.format')}
            description={t('settings.mediaSection.formatImageDescription')}
          />
          <div className={styles.control}>
            <SelectField
              value={image.outputFormat}
              ariaLabel={t('settings.mediaSection.format')}
              options={getCapabilityValues(selectedModel, 'output_format', [
                'png',
                'jpeg',
                'webp',
                'svg',
              ]).map((value) => ({
                value: value as typeof image.outputFormat,
                label: value.toUpperCase(),
              }))}
              onChange={(outputFormat) => saveOption({ outputFormat })}
            />
          </div>
        </div>
      )}
      {selectedModel?.capabilities.n && (
        <div className={styles.row}>
          <SettingLabel
            title={t('settings.mediaSection.count')}
            description={t('settings.mediaSection.countDescription')}
          />
          <div className={styles.control}>
            <StepperField
              className={styles.countControl}
              value={image.count}
              min={Math.max(1, imageCountRange.min)}
              max={Math.min(10, imageCountRange.max)}
              ariaLabel={t('settings.mediaSection.count')}
              onChange={(count) => saveOption({ count })}
            />
          </div>
        </div>
      )}
      {selectedModel?.capabilities.background && (
        <div className={styles.row}>
          <SettingLabel
            title={t('settings.mediaSection.background')}
            description={t('settings.mediaSection.backgroundDescription')}
          />
          <div className={styles.control}>
            <SelectField
              value={image.background}
              ariaLabel={t('settings.mediaSection.background')}
              options={getCapabilityValues(selectedModel, 'background', [
                'auto',
                'transparent',
                'opaque',
              ]).map((value) => ({
                value: value as typeof image.background,
                label: value,
              }))}
              onChange={(background) => saveOption({ background })}
            />
          </div>
        </div>
      )}
      {selectedModel?.capabilities.output_compression && (
        <div className={styles.row}>
          <SettingLabel
            title={t('settings.mediaSection.compression')}
            description={t('settings.mediaSection.compressionDescription')}
          />
          <div className={styles.control}>
            <DecimalField
              value={image.outputCompression}
              min={0}
              max={100}
              step={1}
              ariaLabel={t('settings.mediaSection.compression')}
              onChange={(value) => saveOption({ outputCompression: Math.round(value) })}
            />
          </div>
        </div>
      )}
      {selectedModel?.capabilities.seed && (
        <div className={styles.row}>
          <SettingLabel
            title={t('settings.mediaSection.seed')}
            description={t('settings.mediaSection.seedImageDescription')}
          />
          <div className={styles.control}>
            <TextField
              value={image.seed === null ? '' : String(image.seed)}
              placeholder={t('settings.mediaSection.seedPlaceholder')}
              ariaLabel={t('settings.mediaSection.seed')}
              onChange={(value) => {
                const parsed = Number(value)
                saveOption({
                  seed:
                    value.trim() === '' || !Number.isFinite(parsed)
                      ? null
                      : Math.max(0, Math.round(parsed)),
                })
              }}
            />
          </div>
        </div>
      )}
    </>
  )

  const renderVideoDefaults = (): React.JSX.Element => (
    <>
      {Boolean(selectedModel?.supportedDurations.length) && (
        <div className={styles.row}>
          <SettingLabel
            title={t('settings.mediaSection.duration')}
            description={t('settings.mediaSection.durationDescription')}
          />
          <div className={styles.control}>
            <SelectField
              value={String(video.duration)}
              ariaLabel={t('settings.mediaSection.duration')}
              options={(selectedModel?.supportedDurations ?? []).map((value) => ({
                value: String(value),
                label: `${value}s`,
              }))}
              onChange={(value) => saveOption({ duration: Number(value) })}
            />
          </div>
        </div>
      )}
      {Boolean(selectedModel?.supportedAspectRatios.length) && (
        <div className={styles.row}>
          <SettingLabel
            title={t('settings.mediaSection.videoAspectRatio')}
            description={t('settings.mediaSection.videoAspectRatioDescription')}
          />
          <div className={styles.control}>
            <SelectField
              value={video.aspectRatio}
              ariaLabel={t('settings.mediaSection.videoAspectRatio')}
              options={(selectedModel?.supportedAspectRatios ?? []).map((value) => ({
                value,
                label: value,
              }))}
              onChange={(aspectRatio) => saveOption({ aspectRatio, size: '' })}
            />
          </div>
        </div>
      )}
      {Boolean(selectedModel?.supportedResolutions.length) && (
        <div className={styles.row}>
          <SettingLabel
            title={t('settings.mediaSection.resolution')}
            description={t('settings.mediaSection.resolutionVideoDescription')}
          />
          <div className={styles.control}>
            <SelectField
              value={video.resolution}
              ariaLabel={t('settings.mediaSection.resolution')}
              options={(selectedModel?.supportedResolutions ?? []).map((value) => ({
                value,
                label: value,
              }))}
              onChange={(resolution) => saveOption({ resolution, size: '' })}
            />
          </div>
        </div>
      )}
      {Boolean(selectedModel?.supportedSizes.length) && (
        <div className={styles.row}>
          <SettingLabel
            title={t('settings.mediaSection.exactSize')}
            description={t('settings.mediaSection.exactSizeDescription')}
          />
          <div className={styles.control}>
            <SelectField
              value={video.size}
              ariaLabel={t('settings.mediaSection.exactSize')}
              placeholder={t('settings.mediaSection.seedPlaceholder')}
              options={(selectedModel?.supportedSizes ?? []).map((value) => ({
                value,
                label: value,
              }))}
              onChange={(size) => saveOption({ size })}
            />
          </div>
        </div>
      )}
      {selectedModel?.supportsAudio && (
        <div className={styles.row}>
          <SettingLabel
            title={t('settings.mediaSection.audio')}
            description={t('settings.mediaSection.audioDescription')}
          />
          <Switch
            checked={video.generateAudio}
            ariaLabel={t('settings.mediaSection.audio')}
            onChange={(generateAudio) => saveOption({ generateAudio })}
          />
        </div>
      )}
      {selectedModel?.capabilities.seed && (
        <div className={styles.row}>
          <SettingLabel
            title={t('settings.mediaSection.seed')}
            description={t('settings.mediaSection.seedVideoDescription')}
          />
          <div className={styles.control}>
            <TextField
              value={video.seed === null ? '' : String(video.seed)}
              placeholder={t('settings.mediaSection.seedPlaceholder')}
              ariaLabel={t('settings.mediaSection.seed')}
              onChange={(value) => {
                const parsed = Number(value)
                saveOption({
                  seed:
                    value.trim() === '' || !Number.isFinite(parsed)
                      ? null
                      : Math.max(0, Math.round(parsed)),
                })
              }}
            />
          </div>
        </div>
      )}
    </>
  )

  const renderTtsDefaults = (): React.JSX.Element => (
    <>
      <div className={styles.row}>
        <SettingLabel
          title={t('settings.mediaSection.voice')}
          description={t('settings.mediaSection.voiceDescription')}
        />
        <div className={styles.control}>
          {selectedModel?.supportsCustomVoice ? (
            <TextField
              value={tts.voice}
              placeholder={t('settings.mediaSection.enterVoiceId')}
              ariaLabel={t('settings.mediaSection.voice')}
              onChange={(voice) => saveOption({ voice })}
            />
          ) : (
            <SelectField
              value={tts.voice}
              placeholder={t('settings.mediaSection.selectVoice')}
              ariaLabel={t('settings.mediaSection.voice')}
              searchable
              options={(selectedModel?.supportedVoices ?? []).map((voice) => ({
                value: voice,
                label: voice,
              }))}
              onChange={(voice) => saveOption({ voice })}
            />
          )}
        </div>
      </div>
      <div className={styles.row}>
        <SettingLabel
          title={t('settings.mediaSection.format')}
          description={t('settings.mediaSection.formatTtsDescription')}
        />
        <div className={styles.control}>
          <SelectField
            value={
              ttsResponseFormats.includes(tts.responseFormat)
                ? tts.responseFormat
                : (ttsResponseFormats[0] ?? tts.responseFormat)
            }
            ariaLabel={t('settings.mediaSection.format')}
            options={ttsResponseFormats.map((value) => ({
              value,
              label: value.toUpperCase(),
            }))}
            onChange={(responseFormat) => saveOption({ responseFormat })}
          />
        </div>
      </div>
      {selectedModel?.capabilities.speed && (
        <div className={styles.row}>
          <SettingLabel
            title={t('settings.mediaSection.speed')}
            description={t('settings.mediaSection.speedDescription')}
          />
          <div className={styles.control}>
            <DecimalField
              value={tts.speed}
              min={ttsSpeedRange.min}
              max={ttsSpeedRange.max}
              step={0.1}
              ariaLabel={t('settings.mediaSection.speed')}
              onChange={(speed) => saveOption({ speed })}
            />
          </div>
        </div>
      )}
    </>
  )

  const renderSttDefaults = (): React.JSX.Element => (
    <>
      <div className={styles.row}>
        <SettingLabel
          title={t('settings.mediaSection.language')}
          description={t('settings.mediaSection.languageDescription')}
        />
        <div className={styles.control}>
          <SelectField
            value={stt.language}
            placeholder={t('settings.mediaSection.automaticDetection')}
            ariaLabel={t('settings.mediaSection.language')}
            searchable
            options={languageOptions.map((option) => ({
              value: option.value,
              label: option.label,
            }))}
            onChange={(language) => saveOption({ language })}
          />
        </div>
      </div>
      <div className={styles.row}>
        <SettingLabel
          title={t('settings.mediaSection.temperature')}
          description={t('settings.mediaSection.temperatureDescription')}
        />
        <div className={styles.control}>
          <DecimalField
            value={stt.temperature}
            min={0}
            max={1}
            step={0.1}
            ariaLabel={t('settings.mediaSection.temperature')}
            onChange={(temperature) => saveOption({ temperature })}
          />
        </div>
      </div>
    </>
  )

  return (
    <>
      <header className={styles.pageHeader}>
        <div className={styles.pageTitleGroup}>
          <h1>{t('settings.media')}</h1>
          <p>{t('settings.mediaDescription')}</p>
        </div>
      </header>

      <section className={styles.groupSection}>
        <div className={styles.groupHeader}>
          <h2 className={styles.groupTitle}>{t('settings.mediaSection.connection')}</h2>
        </div>
        <div className={styles.card}>
          <div className={styles.rowWrap}>
            <SettingLabel
              title={t('settings.mediaSection.apiKey')}
              description={t('settings.mediaSection.apiKeyDescription')}
            />
            <div className={styles.statusTag}>
              <Tag tone={hasApiKey ? 'success' : 'warning'}>
                {hasApiKey ? <CircleCheck size={12} /> : <KeyRound size={12} />}
                {hasApiKey
                  ? t('settings.mediaSection.configured')
                  : t('settings.mediaSection.required')}
              </Tag>
            </div>
            {environmentManaged ? (
              <div className={styles.fullControl}>
                <AlertBanner tone="info">
                  {t('settings.apiKeyEnvironment', { variable: 'OPENROUTER_API_KEY' })}
                </AlertBanner>
              </div>
            ) : (
              <>
                <SecretField
                  className={styles.flexControl}
                  value={apiKey}
                  placeholder={t('settings.mediaSection.apiKeyPlaceholder')}
                  ariaLabel={t('settings.mediaSection.apiKey')}
                  onChange={setApiKey}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void saveCredential()
                  }}
                />
                <div className={styles.settingControl}>
                  {hasApiKey && (
                    <Button variant="danger" onClick={() => void deleteCredential()}>
                      {t('settings.mediaSection.delete')}
                    </Button>
                  )}
                  <Button
                    variant="primary"
                    loading={savingKey}
                    disabled={!apiKey.trim()}
                    icon={<Save size={14} />}
                    onClick={() => void saveCredential()}
                  >
                    {t('settings.mediaSection.save')}
                  </Button>
                </div>
              </>
            )}
          </div>

          <div className={styles.row}>
            <SettingLabel
              title={t('settings.mediaSection.balance')}
              description={t('settings.mediaSection.balanceDescription')}
            />
            <div className={styles.settingControl}>
              <strong className={styles.balanceValue}>
                {balanceText || t('pricing.unavailable')}
              </strong>
              <Button
                variant="ghost"
                aria-label={t('settings.mediaSection.refreshBalance')}
                disabled={!hasApiKey}
                icon={<RefreshCw size={14} />}
                onClick={() => void refreshBalance()}
              />
            </div>
          </div>

          <div className={styles.row}>
            <SettingLabel
              title={t('settings.mediaSection.provider')}
              description={t('settings.mediaSection.providerDescription')}
            />
            <div className={styles.settingControl}>
              <Button
                variant="ghost"
                icon={<ExternalLink size={14} />}
                onClick={() => void desktop.openExternal(OPENROUTER_KEYS_URL)}
              >
                {t('settings.mediaSection.getApiKey')}
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className={styles.groupSection}>
        <div className={styles.groupHeader}>
          <h2 className={styles.groupTitle}>
            {t('settings.mediaSection.modelDefaults', { kind: kindLabel })}
          </h2>
        </div>
        <div className={styles.card}>
          <div className={styles.tabRow}>
            <SegmentedControl<MediaKind>
              value={kind}
              options={MEDIA_KINDS.map((value) => ({
                value,
                label: t(`modes.${value}`),
              }))}
              onChange={setKind}
            />
          </div>

          <div className={styles.rowWrap}>
            <SettingLabel
              title={t('settings.mediaSection.model')}
              description={t('settings.mediaSection.modelDescription')}
            />
            <div className={styles.fullControl}>
              <div className={`${styles.settingControl} ${styles.fullControl}`}>
                <SelectField
                  className={`${styles.flexControl} ${styles.modelSelect}`}
                  value={selectedModel?.id ?? ''}
                  ariaLabel={t('settings.mediaSection.model')}
                  searchable
                  emptyLabel={t('settings.mediaSection.noModels')}
                  options={modelOptions}
                  renderOption={(option) => (
                    <span className={styles.modelOption}>
                      <span className={styles.modelOptionName}>{option.label}</span>
                      <span className={styles.modelOptionPrice}>{option.price}</span>
                    </span>
                  )}
                  renderSelected={(option) => (
                    <span className={styles.modelOption}>
                      <span className={styles.modelOptionName}>{option.label}</span>
                      <span className={styles.modelOptionPrice}>{option.price}</span>
                    </span>
                  )}
                  onChange={(modelId) => void changeModel(modelId)}
                />
                <Button
                  variant="ghost"
                  aria-label={t('settings.mediaSection.refreshModels')}
                  loading={refreshingModels}
                  icon={<RefreshCw size={15} />}
                  onClick={() => void refreshModels()}
                />
              </div>
            </div>
          </div>

          {kind === 'image'
            ? renderImageDefaults()
            : kind === 'video'
              ? renderVideoDefaults()
              : kind === 'tts'
                ? renderTtsDefaults()
                : renderSttDefaults()}
        </div>
      </section>
    </>
  )
}
