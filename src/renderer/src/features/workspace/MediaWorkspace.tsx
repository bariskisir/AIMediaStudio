import { estimateTtsCost, getDisplayPrice, IMAGE_QUALITIES } from '@shared/openrouter'
import { createSpeechLanguageOptions } from '@shared/speech'
import type {
  AudioInputSelection,
  GenerateRequest,
  GenerationReference,
  ImageGenerationOptions,
  MediaKind,
  ReferenceImage,
  SttGenerationOptions,
  TtsGenerationOptions,
  VideoGenerationOptions,
} from '@shared/types'
import { toActionableVideoError } from '@shared/video'
import { AudioLines, Copy, Download, ExternalLink, Plus, Sparkles, Upload, X } from 'lucide-react'
import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useGenerationCommands } from '@renderer/hooks/useGenerationCommands'
import { useSettingsCommands } from '@renderer/hooks/useSettingsCommands'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { useAppSelector } from '@renderer/state/useAppStore'
import { Button } from '@renderer/ui/Button'
import { EmptyState, Spinner, Tag, Tooltip } from '@renderer/ui/Feedback'
import { StepperField, TextAreaField, TextField } from '@renderer/ui/Fields'
import { Modal } from '@renderer/ui/Modal'
import { SelectField } from '@renderer/ui/SelectField'
import { Switch } from '@renderer/ui/Switch'
import { useToast } from '@renderer/ui/Toast'
import { formatModelPrice } from '@renderer/utils/formatters'
import { getGenerationStatusTone, isActiveGenerationStatus } from '@renderer/utils/generationStatus'
import {
  createCompatibleModelPatch,
  createSessionSettingsPatch,
  createSupportedGenerationOptions,
  getCapabilityRange,
  getCapabilityValues,
  getTtsResponseFormats,
  sortModelsByOutputPrice,
} from '@renderer/utils/modelSettings'
import { WORKSPACE_INPUT_PERCENT_LIMITS } from '@shared/constants'
import { MediaModeControl } from './MediaModeControl'
import styles from './MediaWorkspace.module.css'

interface PreviewTransform {
  scale: number
  x: number
  y: number
}

interface PreviewDrag {
  pointerId: number
  startClientX: number
  startClientY: number
  originX: number
  originY: number
}

interface PanelResize {
  pointerId: number
  left: number
  availableWidth: number
}

const INITIAL_PREVIEW_TRANSFORM: PreviewTransform = { scale: 1, x: 0, y: 0 }
const MIN_PREVIEW_SCALE = 1
const MAX_PREVIEW_SCALE = 6
const PREVIEW_SCALE_STEP = 0.25
const MIN_INPUT_PANEL_WIDTH = 240
const MIN_OUTPUT_PANEL_WIDTH = 260
const PANEL_SPLITTER_WIDTH = 6

const clampPreviewOffset = (offset: number, scale: number, viewportSize: number): number => {
  const limit = Math.max(0, (viewportSize * (scale - 1)) / 2)
  return Math.min(limit, Math.max(-limit, offset))
}

const clampInputPanelPercent = (percent: number): number =>
  Math.min(
    WORKSPACE_INPUT_PERCENT_LIMITS.max,
    Math.max(WORKSPACE_INPUT_PERCENT_LIMITS.min, percent),
  )

const formatGenerationCost = (costUsd: number): string =>
  `$${costUsd.toFixed(costUsd > 0 && costUsd < 0.0001 ? 6 : 4)}`

const generationOptionsMatch = (
  left: GenerateRequest['options'],
  right: GenerateRequest['options'],
): boolean => {
  const leftEntries = Object.entries(left)
  const rightRecord = right as Record<string, unknown>
  return (
    leftEntries.length === Object.keys(rightRecord).length &&
    leftEntries.every(([key, value]) => rightRecord[key] === value)
  )
}

export const MediaWorkspace = (): React.JSX.Element => {
  const settings = useAppSelector((state) => state.settings)
  const models = useAppSelector((state) => state.models)
  const hasApiKey = useAppSelector((state) => state.hasApiKey)
  const currentSession = useAppSelector((state) => state.currentSession)
  const settingsCommands = useSettingsCommands()
  const generationCommands = useGenerationCommands()
  const toast = useToast()
  const { t } = useTranslation()
  const generationLocked =
    generationCommands.submitting || isActiveGenerationStatus(currentSession?.item?.status)
  const [prompt, setPrompt] = useState('')
  const [references, setReferences] = useState<ReferenceImage[]>([])
  const [audioInput, setAudioInput] = useState<AudioInputSelection | null>(null)
  const [audioSourceSessionId, setAudioSourceSessionId] = useState<string | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewTransform, setPreviewTransform] =
    useState<PreviewTransform>(INITIAL_PREVIEW_TRANSFORM)
  const [inputPanelPercent, setInputPanelPercent] = useState(settings.workspaceInputPercent)
  const previewDrag = useRef<PreviewDrag | null>(null)
  const panelResize = useRef<PanelResize | null>(null)
  const hydratedSessionId = useRef<string | null | undefined>(undefined)
  const workbench = useRef<HTMLDivElement | null>(null)
  const mode = settings.generationMode
  const modeSettings = settings[mode].providers.openrouter
  const sortedModels = useMemo(() => sortModelsByOutputPrice(models[mode]), [mode, models])
  const selectedModel =
    sortedModels.find((model) => model.id === modeSettings.modelId) ?? sortedModels[0]
  const modelOptions = useMemo(
    () =>
      sortedModels.map((model) => ({
        value: model.id,
        label: model.name,
        searchText: `${model.name} ${model.id}`,
        price: formatModelPrice(getDisplayPrice(model), t),
      })),
    [sortedModels, t],
  )
  const languageOptions = useMemo(
    () => createSpeechLanguageOptions(settings.uiLanguage),
    [settings.uiLanguage],
  )

  useEffect(() => {
    if (!panelResize.current) setInputPanelPercent(settings.workspaceInputPercent)
  }, [settings.workspaceInputPercent])

  useEffect(() => {
    const sessionId = currentSession?.id ?? null
    if (hydratedSessionId.current === sessionId) return
    hydratedSessionId.current = sessionId
    if (references.length) {
      void window.app.releaseReferenceImages(references.map((reference) => reference.token))
    }
    if (audioInput) void window.app.releaseAudioInput(audioInput.token)
    setReferences([])
    setAudioInput(null)
    const item = currentSession?.item
    setPrompt(item?.kind === 'stt' ? '' : (item?.prompt ?? ''))
    setAudioSourceSessionId(item?.kind === 'stt' && item.inputAudio ? sessionId : null)
    if (item) void settingsCommands.saveSettings(createSessionSettingsPatch(item))
  }, [
    audioInput,
    currentSession?.id,
    currentSession?.item,
    references,
    settingsCommands.saveSettings,
  ])

  useEffect(() => {
    if (!selectedModel || selectedModel.id === modeSettings.modelId) return
    void settingsCommands.saveSettings(createCompatibleModelPatch(mode, selectedModel, settings))
  }, [mode, modeSettings.modelId, selectedModel, settings, settingsCommands.saveSettings])

  const changeMode = async (value: MediaKind): Promise<void> => {
    if (references.length) {
      await window.app.releaseReferenceImages(references.map((item) => item.token))
    }
    if (audioInput) await window.app.releaseAudioInput(audioInput.token)
    setReferences([])
    setAudioInput(null)
    setAudioSourceSessionId(null)
    await settingsCommands.saveSettings({ generationMode: value })
  }

  const changeModel = async (modelId: string): Promise<void> => {
    const model = sortedModels.find((candidate) => candidate.id === modelId)
    if (!model) return
    if (references.length) {
      await window.app.releaseReferenceImages(references.map((item) => item.token))
    }
    setReferences([])
    await settingsCommands.saveSettings(createCompatibleModelPatch(mode, model, settings))
  }

  const selectReferences = async (): Promise<void> => {
    if (mode !== 'image' && mode !== 'video') return
    const maximum =
      mode === 'image' ? imageReferenceRange.max : (selectedModel?.supportedFrameImages.length ?? 0)
    if (references.length >= maximum) return
    const selected = await window.app.selectReferenceImages(mode)
    const available = Math.max(0, maximum - references.length)
    setReferences((current) => [...current, ...selected.slice(0, available)])
    const discarded = selected.slice(available)
    if (discarded.length) {
      await window.app.releaseReferenceImages(discarded.map((item) => item.token))
    }
  }

  const removeReference = async (token: string): Promise<void> => {
    setReferences((current) => current.filter((item) => item.token !== token))
    await window.app.releaseReferenceImages([token])
  }

  const selectAudioInput = async (): Promise<void> => {
    const selected = await window.app.selectAudioInput()
    if (!selected) return
    if (audioInput) await window.app.releaseAudioInput(audioInput.token)
    setAudioInput(selected)
    setAudioSourceSessionId(null)
  }

  const removeAudioInput = async (): Promise<void> => {
    if (audioInput) await window.app.releaseAudioInput(audioInput.token)
    setAudioInput(null)
    setAudioSourceSessionId(null)
  }

  const openPreview = (url: string): void => {
    previewDrag.current = null
    setPreviewTransform(INITIAL_PREVIEW_TRANSFORM)
    setPreviewUrl(url)
  }

  const closePreview = (): void => {
    previewDrag.current = null
    setPreviewTransform(INITIAL_PREVIEW_TRANSFORM)
    setPreviewUrl(null)
  }

  const zoomPreview = (event: ReactWheelEvent<HTMLButtonElement>): void => {
    event.preventDefault()
    const viewport = event.currentTarget.getBoundingClientRect()
    setPreviewTransform((current) => {
      const direction = event.deltaY < 0 ? PREVIEW_SCALE_STEP : -PREVIEW_SCALE_STEP
      const scale = Math.min(
        MAX_PREVIEW_SCALE,
        Math.max(MIN_PREVIEW_SCALE, current.scale + direction),
      )
      if (scale === MIN_PREVIEW_SCALE) return INITIAL_PREVIEW_TRANSFORM
      const ratio = scale / current.scale
      const pointerX = event.clientX - viewport.left - viewport.width / 2
      const pointerY = event.clientY - viewport.top - viewport.height / 2
      return {
        scale,
        x: clampPreviewOffset(pointerX - (pointerX - current.x) * ratio, scale, viewport.width),
        y: clampPreviewOffset(pointerY - (pointerY - current.y) * ratio, scale, viewport.height),
      }
    })
  }

  const beginPreviewPan = (event: ReactPointerEvent<HTMLButtonElement>): void => {
    if (previewTransform.scale === MIN_PREVIEW_SCALE) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    previewDrag.current = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      originX: previewTransform.x,
      originY: previewTransform.y,
    }
  }

  const panPreview = (event: ReactPointerEvent<HTMLButtonElement>): void => {
    const drag = previewDrag.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const viewport = event.currentTarget.getBoundingClientRect()
    setPreviewTransform((current) => ({
      ...current,
      x: clampPreviewOffset(
        drag.originX + event.clientX - drag.startClientX,
        current.scale,
        viewport.width,
      ),
      y: clampPreviewOffset(
        drag.originY + event.clientY - drag.startClientY,
        current.scale,
        viewport.height,
      ),
    }))
  }

  const endPreviewPan = (event: ReactPointerEvent<HTMLButtonElement>): void => {
    if (previewDrag.current?.pointerId !== event.pointerId) return
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    previewDrag.current = null
  }

  const resizePanelsToPointer = (clientX: number, resize: PanelResize): number => {
    const minimumInput = Math.min(MIN_INPUT_PANEL_WIDTH, resize.availableWidth / 2)
    const maximumInput = Math.max(minimumInput, resize.availableWidth - MIN_OUTPUT_PANEL_WIDTH)
    const inputWidth = Math.min(maximumInput, Math.max(minimumInput, clientX - resize.left))
    const percent = (inputWidth / resize.availableWidth) * 100
    setInputPanelPercent(percent)
    return percent
  }

  const saveInputPanelPercent = (percent: number): void => {
    void settingsCommands.saveSettings({ workspaceInputPercent: clampInputPanelPercent(percent) })
  }

  const beginPanelResize = (event: ReactPointerEvent<HTMLHRElement>): void => {
    const bounds = workbench.current?.getBoundingClientRect()
    if (!bounds) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const resize = {
      pointerId: event.pointerId,
      left: bounds.left,
      availableWidth: Math.max(1, bounds.width - PANEL_SPLITTER_WIDTH),
    }
    panelResize.current = resize
    resizePanelsToPointer(event.clientX, resize)
  }

  const continuePanelResize = (event: ReactPointerEvent<HTMLHRElement>): void => {
    const resize = panelResize.current
    if (!resize || resize.pointerId !== event.pointerId) return
    resizePanelsToPointer(event.clientX, resize)
  }

  const endPanelResize = (event: ReactPointerEvent<HTMLHRElement>): void => {
    const resize = panelResize.current
    if (!resize || resize.pointerId !== event.pointerId) return
    const percent = resizePanelsToPointer(event.clientX, resize)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    panelResize.current = null
    saveInputPanelPercent(percent)
  }

  const resetPanelSplit = (): void => {
    setInputPanelPercent(WORKSPACE_INPUT_PERCENT_LIMITS.default)
    saveInputPanelPercent(WORKSPACE_INPUT_PERCENT_LIMITS.default)
  }

  const resizePanelsWithKeyboard = (event: ReactKeyboardEvent<HTMLHRElement>): void => {
    if (event.key === 'Home') {
      event.preventDefault()
      resetPanelSplit()
      return
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const direction =
      event.key === 'ArrowLeft'
        ? -WORKSPACE_INPUT_PERCENT_LIMITS.step
        : WORKSPACE_INPUT_PERCENT_LIMITS.step
    const percent = clampInputPanelPercent(inputPanelPercent + direction)
    setInputPanelPercent(percent)
    saveInputPanelPercent(percent)
  }

  const generationReferences = (): GenerationReference[] =>
    references.map((reference, index) => ({
      token: reference.token,
      role:
        mode === 'image'
          ? 'reference'
          : mode === 'video'
            ? (selectedModel?.supportedFrameImages[index] ?? 'first_frame')
            : 'reference',
    }))

  const saveModeOption = (patch: Record<string, unknown>): void => {
    if (mode === 'image') {
      void settingsCommands.saveSettings({ image: { providers: { openrouter: patch } } })
    } else if (mode === 'video') {
      void settingsCommands.saveSettings({ video: { providers: { openrouter: patch } } })
    } else if (mode === 'tts') {
      void settingsCommands.saveSettings({ tts: { providers: { openrouter: patch } } })
    } else {
      void settingsCommands.saveSettings({ stt: { providers: { openrouter: patch } } })
    }
  }

  const generate = async (): Promise<void> => {
    const hasAudioInput = Boolean(audioInput || audioSourceSessionId)
    if (
      generationLocked ||
      !selectedModel ||
      (mode === 'stt' ? !hasAudioInput : !prompt.trim()) ||
      (mode === 'image' && references.length < imageReferenceRange.min)
    ) {
      return
    }
    let request: GenerateRequest
    if (mode === 'image') {
      request = {
        kind: 'image',
        prompt,
        modelId: selectedModel.id,
        options: createSupportedGenerationOptions(
          'image',
          selectedModel,
          settings,
        ) as ImageGenerationOptions,
        references: generationReferences(),
        ...(currentSession && !currentSession.item ? { sessionId: currentSession.id } : {}),
      }
    } else if (mode === 'video') {
      request = {
        kind: 'video',
        prompt,
        modelId: selectedModel.id,
        options: createSupportedGenerationOptions(
          'video',
          selectedModel,
          settings,
        ) as VideoGenerationOptions,
        references: generationReferences(),
        ...(currentSession && !currentSession.item ? { sessionId: currentSession.id } : {}),
      }
    } else if (mode === 'tts') {
      request = {
        kind: 'tts',
        prompt,
        modelId: selectedModel.id,
        options: createSupportedGenerationOptions(
          'tts',
          selectedModel,
          settings,
        ) as TtsGenerationOptions,
        ...(currentSession && !currentSession.item ? { sessionId: currentSession.id } : {}),
      }
    } else {
      request = {
        kind: 'stt',
        modelId: selectedModel.id,
        options: createSupportedGenerationOptions(
          'stt',
          selectedModel,
          settings,
        ) as SttGenerationOptions,
        audio: audioInput
          ? { token: audioInput.token }
          : { sourceSessionId: audioSourceSessionId ?? '' },
        ...(currentSession && !currentSession.item ? { sessionId: currentSession.id } : {}),
      }
    }
    if (await generationCommands.generate(request)) {
      setReferences([])
      setAudioInput(null)
    }
  }

  const imageSettings = settings.image.providers.openrouter
  const videoSettings = settings.video.providers.openrouter
  const ttsSettings = settings.tts.providers.openrouter
  const sttSettings = settings.stt.providers.openrouter
  const imageReferenceCapability = selectedModel?.capabilities.input_references
  const imageReferenceRange =
    imageReferenceCapability?.type === 'range'
      ? { min: imageReferenceCapability.min, max: imageReferenceCapability.max }
      : imageReferenceCapability
        ? { min: 0, max: 20 }
        : { min: 0, max: 0 }
  const minimumReferences = mode === 'image' ? imageReferenceRange.min : 0
  const imageCountRange = getCapabilityRange(selectedModel, 'n', { min: 1, max: 10 })
  const ttsResponseFormats = getTtsResponseFormats(selectedModel)
  const ttsSpeedCapability = selectedModel?.capabilities.speed
  const ttsSpeedRange = getCapabilityRange(selectedModel, 'speed', { min: 0.25, max: 4 })
  const supportsReferences =
    mode === 'image'
      ? Boolean(selectedModel?.capabilities.input_references)
      : mode === 'video'
        ? Boolean(selectedModel?.supportedFrameImages.length)
        : false
  const activeStatus = currentSession?.item?.status
  const resultItem = currentSession?.item
  const composerOptions = selectedModel
    ? createSupportedGenerationOptions(mode, selectedModel, settings)
    : null
  const isRegeneration = Boolean(
    resultItem &&
    selectedModel &&
    composerOptions &&
    references.length === 0 &&
    resultItem.kind === mode &&
    resultItem.modelId === selectedModel.id &&
    (mode === 'stt'
      ? audioInput === null && audioSourceSessionId === currentSession?.id
      : resultItem.prompt === prompt) &&
    generationOptionsMatch(resultItem.options, composerOptions),
  )
  const resultModel = resultItem
    ? models[resultItem.kind].find((candidate) => candidate.id === resultItem.modelId)
    : undefined
  const resultModelName = resultItem ? (resultModel?.name ?? resultItem.modelId) : null
  const estimatedResultCost =
    resultItem?.kind === 'tts' && resultItem.status === 'completed' && resultModel
      ? estimateTtsCost(resultModel, resultItem.prompt)
      : null
  const resultCost = resultItem?.costUsd ?? estimatedResultCost ?? undefined
  const resultCostIsEstimated =
    resultItem?.kind === 'tts' && resultItem.costUsd === undefined && estimatedResultCost !== null
  const generating = isActiveGenerationStatus(activeStatus)
  const ttsVoiceRequired = Boolean(
    mode === 'tts' &&
    selectedModel &&
    !selectedModel.supportsCustomVoice &&
    selectedModel.supportedVoices.length,
  )
  const hasRequiredInput =
    mode === 'stt'
      ? Boolean(audioInput || audioSourceSessionId)
      : Boolean(
          prompt.trim() &&
          references.length >= minimumReferences &&
          (!ttsVoiceRequired || ttsSettings.voice.trim()),
        )

  const copyTranscription = (): void => {
    if (resultItem?.resultText) {
      void generationCommands.copyText(resultItem.resultText)
      toast.showSuccess(t('common.copy'))
    }
  }
  const workbenchStyle = {
    '--input-panel-width': `${inputPanelPercent}%`,
  } as CSSProperties

  return (
    <div ref={workbench} className={styles.workbench} style={workbenchStyle}>
      <section className={styles.inputPanel}>
        <header className={`${styles.panelHeader} ${styles.inputHeader}`}>
          <strong>{t('home.input')}</strong>
          <div className={styles.modeControls}>
            <MediaModeControl value={mode} onChange={(value) => void changeMode(value)} />
          </div>
        </header>
        <div className={styles.panelScroll}>
          <div className={styles.composer}>
            {!hasApiKey && (
              <p className={styles.apiKeyNotice}>
                {t('home.apiKeyMissing', { mode: t(`modes.${mode}`) })}
              </p>
            )}
            {mode === 'stt' ? (
              <div className={styles.audioInputField}>
                {audioInput || audioSourceSessionId ? (
                  <div className={styles.audioInputSummary}>
                    <AudioLines size={18} />
                    <span>
                      {audioInput?.name ?? currentSession?.item?.inputAudio?.originalName}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={t('home.removeAudio')}
                      icon={<X size={14} />}
                      onClick={() => void removeAudioInput()}
                    />
                  </div>
                ) : (
                  <Button
                    className={styles.audioUploadButton}
                    icon={<Upload size={16} />}
                    onClick={() => void selectAudioInput()}
                  >
                    {t('home.selectAudioFile')}
                  </Button>
                )}
                <span className={styles.audioHint}>{t('home.audioFormatsHint')}</span>
              </div>
            ) : (
              <TextAreaField
                className={styles.prompt}
                value={prompt}
                rows={6}
                maxLength={20_000}
                placeholder={
                  mode === 'tts'
                    ? t('home.enterTextToSynthesize')
                    : t('home.describeToCreate', { mode: t(`modes.${mode}`) })
                }
                onChange={setPrompt}
              />
            )}
            <SelectField
              className={styles.modelSelect}
              value={selectedModel?.id ?? ''}
              placeholder={t('home.selectModel')}
              searchable
              emptyLabel={t('home.noModelsAvailable')}
              options={modelOptions}
              renderOption={(option) => (
                <span className={styles.modelOption}>
                  <span className={styles.modelName}>{option.label}</span>
                  <span className={styles.modelPrice}>{option.price}</span>
                </span>
              )}
              renderSelected={(option) => (
                <span className={styles.modelOption}>
                  <span className={styles.modelName}>{option.label}</span>
                  <span className={styles.modelPrice}>{option.price}</span>
                </span>
              )}
              onChange={(value) => void changeModel(value)}
            />

            <div className={styles.settingsGrid}>
              {mode === 'image' ? (
                <>
                  {selectedModel?.capabilities.aspect_ratio && (
                    <SelectField
                      value={imageSettings.aspectRatio}
                      ariaLabel={t('settings.mediaSection.aspectRatio')}
                      options={getCapabilityValues(selectedModel, 'aspect_ratio').map((value) => ({
                        value,
                        label: value,
                      }))}
                      onChange={(aspectRatio) => saveModeOption({ aspectRatio })}
                    />
                  )}
                  {selectedModel?.capabilities.resolution && (
                    <SelectField
                      value={imageSettings.resolution}
                      ariaLabel={t('settings.mediaSection.resolution')}
                      options={getCapabilityValues(selectedModel, 'resolution').map((value) => ({
                        value,
                        label: value,
                      }))}
                      onChange={(resolution) => saveModeOption({ resolution })}
                    />
                  )}
                  {selectedModel?.capabilities.quality && (
                    <SelectField
                      value={imageSettings.quality}
                      ariaLabel={t('settings.mediaSection.quality')}
                      options={getCapabilityValues(selectedModel, 'quality', [
                        ...IMAGE_QUALITIES,
                      ]).map((raw) => {
                        const value = raw as typeof imageSettings.quality
                        return { value, label: t(`home.imageQuality.${value}`) }
                      })}
                      onChange={(quality) => saveModeOption({ quality })}
                    />
                  )}
                  {selectedModel?.capabilities.output_format && (
                    <SelectField
                      value={imageSettings.outputFormat}
                      ariaLabel={t('settings.mediaSection.format')}
                      options={getCapabilityValues(selectedModel, 'output_format', [
                        'png',
                        'jpeg',
                        'webp',
                        'svg',
                      ]).map((raw) => {
                        const value = raw as typeof imageSettings.outputFormat
                        return { value, label: t(`home.imageFormat.${value}`) }
                      })}
                      onChange={(outputFormat) => saveModeOption({ outputFormat })}
                    />
                  )}
                  {selectedModel?.capabilities.n && (
                    <StepperField
                      label={t('home.count')}
                      min={Math.max(1, imageCountRange.min)}
                      max={Math.min(10, imageCountRange.max)}
                      value={imageSettings.count}
                      ariaLabel={t('home.count')}
                      onChange={(count) => saveModeOption({ count })}
                    />
                  )}
                  {selectedModel?.capabilities.background && (
                    <SelectField
                      value={imageSettings.background}
                      ariaLabel={t('settings.mediaSection.background')}
                      options={getCapabilityValues(selectedModel, 'background', [
                        'auto',
                        'transparent',
                        'opaque',
                      ]).map((raw) => {
                        const value = raw as typeof imageSettings.background
                        return { value, label: t(`home.imageBackground.${value}`) }
                      })}
                      onChange={(background) => saveModeOption({ background })}
                    />
                  )}
                  {selectedModel?.capabilities.output_compression && (
                    <StepperField
                      className={styles.wideOption}
                      label={t('home.compression')}
                      min={0}
                      max={100}
                      step={5}
                      value={imageSettings.outputCompression}
                      ariaLabel={t('home.compression')}
                      onChange={(outputCompression) => saveModeOption({ outputCompression })}
                    />
                  )}
                  {selectedModel?.capabilities.seed && (
                    <TextField
                      value={imageSettings.seed === null ? '' : String(imageSettings.seed)}
                      placeholder={t('home.seed')}
                      ariaLabel={t('home.seed')}
                      onChange={(value) => {
                        const parsed = Number(value)
                        saveModeOption({
                          seed:
                            value.trim() === '' || !Number.isFinite(parsed)
                              ? null
                              : Math.max(0, Math.round(parsed)),
                        })
                      }}
                    />
                  )}
                </>
              ) : mode === 'video' ? (
                <>
                  {Boolean(selectedModel?.supportedDurations.length) && (
                    <SelectField
                      value={String(videoSettings.duration)}
                      ariaLabel={t('settings.mediaSection.duration')}
                      options={(selectedModel?.supportedDurations ?? []).map((value) => ({
                        value: String(value),
                        label: `${value}s`,
                      }))}
                      onChange={(duration) => saveModeOption({ duration: Number(duration) })}
                    />
                  )}
                  {Boolean(selectedModel?.supportedAspectRatios.length) && (
                    <SelectField
                      value={videoSettings.aspectRatio}
                      ariaLabel={t('settings.mediaSection.videoAspectRatio')}
                      options={(selectedModel?.supportedAspectRatios ?? []).map((value) => ({
                        value,
                        label: value,
                      }))}
                      onChange={(aspectRatio) => saveModeOption({ aspectRatio, size: '' })}
                    />
                  )}
                  {Boolean(selectedModel?.supportedResolutions.length) && (
                    <SelectField
                      value={videoSettings.resolution}
                      ariaLabel={t('settings.mediaSection.resolution')}
                      options={(selectedModel?.supportedResolutions ?? []).map((value) => ({
                        value,
                        label: value,
                      }))}
                      onChange={(resolution) => saveModeOption({ resolution, size: '' })}
                    />
                  )}
                  {Boolean(selectedModel?.supportedSizes.length) && (
                    <SelectField
                      value={videoSettings.size}
                      placeholder={t('home.exactSize')}
                      ariaLabel={t('home.exactVideoSize')}
                      options={(selectedModel?.supportedSizes ?? []).map((value) => ({
                        value,
                        label: value,
                      }))}
                      onChange={(size) => saveModeOption({ size })}
                    />
                  )}
                  {selectedModel?.supportsAudio && (
                    <div className={styles.switchField}>
                      <span className={styles.switchLabel}>{t('home.audio')}</span>
                      <Switch
                        size="sm"
                        checked={videoSettings.generateAudio}
                        ariaLabel={t('home.audio')}
                        onChange={(generateAudio) => saveModeOption({ generateAudio })}
                      />
                    </div>
                  )}
                  {selectedModel?.capabilities.seed && (
                    <TextField
                      value={videoSettings.seed === null ? '' : String(videoSettings.seed)}
                      placeholder={t('home.seed')}
                      ariaLabel={t('home.seed')}
                      onChange={(value) => {
                        const parsed = Number(value)
                        saveModeOption({
                          seed:
                            value.trim() === '' || !Number.isFinite(parsed)
                              ? null
                              : Math.max(0, Math.round(parsed)),
                        })
                      }}
                    />
                  )}
                </>
              ) : mode === 'tts' ? (
                <>
                  {selectedModel?.supportsCustomVoice ? (
                    <TextField
                      value={ttsSettings.voice}
                      placeholder={t('home.voiceId')}
                      ariaLabel={t('home.voiceId')}
                      onChange={(voice) => saveModeOption({ voice })}
                    />
                  ) : selectedModel?.supportedVoices.length ? (
                    <SelectField
                      value={ttsSettings.voice}
                      placeholder={t('home.voice')}
                      ariaLabel={t('home.voice')}
                      searchable
                      options={(selectedModel?.supportedVoices ?? []).map((voice) => ({
                        value: voice,
                        label: voice,
                      }))}
                      onChange={(voice) => saveModeOption({ voice })}
                    />
                  ) : null}
                  <SelectField
                    value={
                      ttsResponseFormats.includes(ttsSettings.responseFormat)
                        ? ttsSettings.responseFormat
                        : (ttsResponseFormats[0] ?? ttsSettings.responseFormat)
                    }
                    ariaLabel={t('settings.mediaSection.format')}
                    options={ttsResponseFormats.map((value) => ({
                      value,
                      label: t(`home.audioFormat.${value}`),
                    }))}
                    onChange={(responseFormat) => saveModeOption({ responseFormat })}
                  />
                  {ttsSpeedCapability && (
                    <StepperField
                      label={t('home.speed')}
                      min={ttsSpeedRange.min}
                      max={ttsSpeedRange.max}
                      step={0.05}
                      value={ttsSettings.speed}
                      ariaLabel={t('home.speed')}
                      onChange={(speed) => saveModeOption({ speed })}
                    />
                  )}
                  <span className={styles.speechHint}>{t('home.speechHint')}</span>
                </>
              ) : (
                <>
                  <SelectField
                    value={sttSettings.language}
                    placeholder={t('home.automaticLanguage')}
                    ariaLabel={t('settings.mediaSection.language')}
                    searchable
                    options={languageOptions.map((option) => ({
                      value: option.value,
                      label: option.label,
                    }))}
                    onChange={(language) => saveModeOption({ language })}
                  />
                  <StepperField
                    className={styles.wideOption}
                    label={t('home.temperature')}
                    min={0}
                    max={1}
                    step={0.1}
                    value={sttSettings.temperature}
                    ariaLabel={t('home.temperature')}
                    onChange={(temperature) => saveModeOption({ temperature })}
                  />
                </>
              )}
            </div>

            {supportsReferences && (
              <div className={styles.references}>
                {references.map((reference, index) => (
                  <div className={styles.reference} key={reference.token}>
                    <img src={reference.previewUrl} alt={reference.name} />
                    <span className={styles.referenceName}>
                      {mode === 'video'
                        ? selectedModel?.supportedFrameImages[index]?.replace('_', ' ')
                        : reference.name}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={t('common.remove')}
                      icon={<X size={13} />}
                      onClick={() => void removeReference(reference.token)}
                    />
                  </div>
                ))}
                <Button
                  icon={<Plus size={14} />}
                  disabled={
                    references.length >=
                    (mode === 'image'
                      ? imageReferenceRange.max
                      : (selectedModel?.supportedFrameImages.length ?? 0))
                  }
                  onClick={() => void selectReferences()}
                >
                  {mode === 'image' ? t('home.addReference') : t('home.addFrame')}
                </Button>
                {mode === 'image' && references.length < minimumReferences && (
                  <span className={styles.referenceHint}>
                    {t('home.referencesRequired', { min: minimumReferences })}
                  </span>
                )}
              </div>
            )}
            <Button
              variant="primary"
              block
              icon={<Sparkles size={17} />}
              loading={generationLocked}
              disabled={generationLocked || !hasRequiredInput || !selectedModel || !hasApiKey}
              onClick={() => void generate()}
            >
              {isRegeneration ? t('home.regenerate') : t('home.generate')}
            </Button>
          </div>
        </div>
      </section>

      <hr
        className={styles.panelSplitter}
        aria-label={t('home.resizePanels')}
        aria-orientation="vertical"
        aria-valuemin={WORKSPACE_INPUT_PERCENT_LIMITS.min}
        aria-valuemax={WORKSPACE_INPUT_PERCENT_LIMITS.max}
        aria-valuenow={Math.round(inputPanelPercent)}
        tabIndex={0}
        onPointerDown={beginPanelResize}
        onPointerMove={continuePanelResize}
        onPointerUp={endPanelResize}
        onPointerCancel={endPanelResize}
        onDoubleClick={resetPanelSplit}
        onKeyDown={resizePanelsWithKeyboard}
      />

      <section className={styles.outputPanel}>
        <header className={`${styles.panelHeader} ${styles.outputHeader}`}>
          <strong>{t('home.output')}</strong>
          {resultItem && (
            <div className={styles.outputMeta}>
              <span className={styles.outputModelName} title={resultModelName ?? undefined}>
                {resultModelName}
              </span>
              <span className={styles.metaSeparator} aria-hidden="true" />
              <span
                className={styles.cost}
                title={resultCostIsEstimated ? t('home.estimatedCost') : undefined}
              >
                {resultCost !== undefined
                  ? `${resultCostIsEstimated ? '~' : ''}${formatGenerationCost(resultCost)}`
                  : '—'}
              </span>
              <span className={styles.metaSeparator} aria-hidden="true" />
              <Tag tone={getGenerationStatusTone(resultItem.status)}>
                {resultItem.status.replace('_', ' ')}
              </Tag>
            </div>
          )}
        </header>
        <div className={styles.panelScroll}>
          {!currentSession?.item ? (
            <div className={styles.emptyOutput}>
              <EmptyState title={t('home.emptyOutput')} />
            </div>
          ) : (
            <div className={styles.result}>
              {generating && (
                <div className={styles.processing}>
                  <Spinner size={20} />
                  <span>
                    {currentSession.item.kind === 'video'
                      ? t('home.videoGenerating')
                      : currentSession.item.kind === 'tts'
                        ? t('home.speechGenerating')
                        : currentSession.item.kind === 'stt'
                          ? t('home.transcribing')
                          : t('home.imageGenerating')}
                  </span>
                </div>
              )}
              {currentSession.item.error && (
                <p className={styles.error}>
                  {currentSession.item.kind === 'video'
                    ? toActionableVideoError(currentSession.item.error)
                    : currentSession.item.error}
                </p>
              )}
              <div className={styles.mediaGrid}>
                {currentSession.item.assets.map((asset) => (
                  <figure key={asset.id} className={styles.mediaCard}>
                    {currentSession.item?.kind === 'image' ? (
                      <button
                        type="button"
                        className={styles.previewButton}
                        aria-label={t('home.openImagePreview')}
                        onClick={() => openPreview(asset.url)}
                      >
                        <img src={asset.url} alt={currentSession.title} />
                      </button>
                    ) : currentSession.item?.kind === 'video' ? (
                      <video src={asset.url} controls preload="metadata" />
                    ) : (
                      <audio
                        className={styles.audioOutput}
                        src={asset.url}
                        controls
                        preload="metadata"
                      />
                    )}
                    <figcaption>
                      <Tooltip title={t('home.saveAs')}>
                        <Button
                          variant="ghost"
                          aria-label={t('home.saveAs')}
                          icon={<Download size={16} />}
                          onClick={() =>
                            void generationCommands.saveMedia(currentSession.id, asset.id)
                          }
                        />
                      </Tooltip>
                      <Tooltip title={t('home.showInFolder')}>
                        <Button
                          variant="ghost"
                          aria-label={t('home.showInFolder')}
                          icon={<ExternalLink size={16} />}
                          onClick={() =>
                            void generationCommands.showInFolder(currentSession.id, asset.id)
                          }
                        />
                      </Tooltip>
                    </figcaption>
                  </figure>
                ))}
              </div>
              {currentSession.item.kind === 'stt' && currentSession.item.status === 'completed' && (
                <section className={styles.transcriptionOutput}>
                  <header className={styles.transcriptionHeader}>
                    <strong>{t('home.transcription')}</strong>
                    <Tooltip title={t('home.copyTranscription')}>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={t('home.copyTranscription')}
                        icon={<Copy size={15} />}
                        disabled={!currentSession.item.resultText}
                        onClick={copyTranscription}
                      />
                    </Tooltip>
                  </header>
                  <textarea
                    className={styles.transcriptionText}
                    value={currentSession.item.resultText ?? ''}
                    readOnly
                    rows={4}
                  />
                </section>
              )}
            </div>
          )}
        </div>
      </section>

      <Modal open={previewUrl !== null} title="" bare onClose={closePreview}>
        {previewUrl && (
          <button
            type="button"
            className={styles.previewViewport}
            aria-label={t('home.imagePreviewAria')}
            onWheel={zoomPreview}
            onPointerDown={beginPreviewPan}
            onPointerMove={panPreview}
            onPointerUp={endPreviewPan}
            onPointerCancel={endPreviewPan}
            onDoubleClick={() => setPreviewTransform(INITIAL_PREVIEW_TRANSFORM)}
          >
            <img
              className={styles.fullPreview}
              src={previewUrl}
              alt={t('home.generatedPreview')}
              draggable={false}
              style={{
                transform: `translate3d(${previewTransform.x}px, ${previewTransform.y}px, 0) scale(${previewTransform.scale})`,
              }}
            />
          </button>
        )}
      </Modal>
    </div>
  )
}
