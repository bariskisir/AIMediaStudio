import type {
  ACCENT_COLORS,
  APP_LOCALES,
  LOG_LEVELS,
  RESOLVED_THEMES,
  THEME_MODES,
  TIME_FORMATS,
  TRAY_ICON_PRESETS,
} from './constants'
import type {
  AudioInputFormat,
  ImageBackground,
  ImageOutputFormat,
  ImageQuality,
  MediaKind,
  MediaModel,
  OpenRouterProvider,
  TtsOutputFormat,
} from './openrouter'

export type { MediaKind, MediaModel } from './openrouter'

export type AppLocale = (typeof APP_LOCALES)[number]
export type ThemeMode = (typeof THEME_MODES)[number]
export type ResolvedTheme = (typeof RESOLVED_THEMES)[number]
export type AccentColor = (typeof ACCENT_COLORS)[number]
export type TimeFormat = (typeof TIME_FORMATS)[number]
export type TrayIconPreset = (typeof TRAY_ICON_PRESETS)[number]
export type LogLevel = (typeof LOG_LEVELS)[number]
export type DesktopPlatform = 'win32' | 'darwin' | 'linux'
export type ApiProviderKeySource = 'stored' | 'environment'

export interface ImageProviderSettings {
  modelId: string
  resolution: string
  aspectRatio: string
  quality: ImageQuality
  outputFormat: ImageOutputFormat
  count: number
  background: ImageBackground
  outputCompression: number
  seed: number | null
}

export interface VideoProviderSettings {
  modelId: string
  duration: number
  resolution: string
  aspectRatio: string
  size: string
  generateAudio: boolean
  seed: number | null
}

export interface TtsProviderSettings {
  modelId: string
  voice: string
  responseFormat: TtsOutputFormat
  speed: number
}

export interface SttProviderSettings {
  modelId: string
  language: string
  temperature: number
}

export interface AppSettings {
  settingsRevision: 2
  uiLanguage: AppLocale
  theme: ThemeMode
  accentColor: AccentColor
  pageZoom: number
  workspaceInputPercent: number
  timeFormat: TimeFormat
  generationMode: MediaKind
  image: { provider: OpenRouterProvider; providers: { openrouter: ImageProviderSettings } }
  video: { provider: OpenRouterProvider; providers: { openrouter: VideoProviderSettings } }
  tts: { provider: OpenRouterProvider; providers: { openrouter: TtsProviderSettings } }
  stt: { provider: OpenRouterProvider; providers: { openrouter: SttProviderSettings } }
  alwaysOnTop: boolean
  contentProtection: boolean
  windowOpacity: number
  trayIcon: TrayIconPreset
  showTaskbar: boolean
  showTrayIcon: boolean
  minimizeToTrayOnClose: boolean
  startMinimized: boolean
  autoUpdate: boolean
  unattendedUpdates: boolean
  telemetryEnabled: boolean
  logLevel: LogLevel
}

export type AppSettingsPatch = {
  [Key in keyof Omit<AppSettings, 'settingsRevision' | 'image' | 'video' | 'tts' | 'stt'>]?:
    AppSettings[Key] | undefined
} & {
  image?:
    | {
        provider?: OpenRouterProvider | undefined
        providers?:
          | {
              openrouter?:
                | { [Key in keyof ImageProviderSettings]?: ImageProviderSettings[Key] | undefined }
                | undefined
            }
          | undefined
      }
    | undefined
  video?:
    | {
        provider?: OpenRouterProvider | undefined
        providers?:
          | {
              openrouter?:
                | { [Key in keyof VideoProviderSettings]?: VideoProviderSettings[Key] | undefined }
                | undefined
            }
          | undefined
      }
    | undefined
  tts?:
    | {
        provider?: OpenRouterProvider | undefined
        providers?:
          | {
              openrouter?:
                | { [Key in keyof TtsProviderSettings]?: TtsProviderSettings[Key] | undefined }
                | undefined
            }
          | undefined
      }
    | undefined
  stt?:
    | {
        provider?: OpenRouterProvider | undefined
        providers?:
          | {
              openrouter?:
                | { [Key in keyof SttProviderSettings]?: SttProviderSettings[Key] | undefined }
                | undefined
            }
          | undefined
      }
    | undefined
}

export interface ApiBalance {
  amount: number
  units: string
}

export interface ApiKeySaveResult {
  balance: ApiBalance[]
  models: Record<MediaKind, MediaModel[]>
}

export interface ReferenceImage {
  token: string
  name: string
  mediaType: string
  previewUrl: string
}

export interface AudioInputSelection {
  token: string
  name: string
  mediaType: string
  format: AudioInputFormat
  size: number
}

export interface PersistedAudioInput {
  originalName: string
  fileName: string
  mediaType: string
  format: AudioInputFormat
  size: number
}

export interface MediaAsset {
  id: string
  fileName: string
  mediaType: string
  size: number
  url: string
}

export interface PcmAudioFormat {
  sampleRate: number
  channels: number
  bitsPerSample: number
}

export interface ImageGenerationOptions {
  resolution?: string
  aspectRatio?: string
  quality?: ImageQuality
  outputFormat?: ImageOutputFormat
  count?: number
  background?: ImageBackground
  outputCompression?: number
  seed?: number
}

export interface VideoGenerationOptions {
  duration?: number
  resolution?: string
  aspectRatio?: string
  size?: string
  generateAudio?: boolean
  seed?: number
}

export interface TtsGenerationOptions {
  voice?: string
  responseFormat: TtsOutputFormat
  speed?: number
}

export interface SttGenerationOptions {
  language?: string
  temperature?: number
}

export interface GenerationReference {
  token: string
  role: 'reference' | 'first_frame' | 'last_frame'
}

export type GenerateRequest =
  | {
      kind: 'image'
      prompt: string
      modelId: string
      options: ImageGenerationOptions
      references: GenerationReference[]
      sessionId?: string
    }
  | {
      kind: 'tts'
      prompt: string
      modelId: string
      options: TtsGenerationOptions
      sessionId?: string
    }
  | {
      kind: 'stt'
      modelId: string
      options: SttGenerationOptions
      audio: { token: string } | { sourceSessionId: string }
      sessionId?: string
    }
  | {
      kind: 'video'
      prompt: string
      modelId: string
      options: VideoGenerationOptions
      references: GenerationReference[]
      sessionId?: string
    }

export type GenerationStatus = (typeof import('./constants').GENERATION_STATUSES)[number]

export interface GenerationItem {
  id: string
  kind: MediaKind
  provider: OpenRouterProvider
  modelId: string
  prompt: string
  status: GenerationStatus
  createdAt: string
  updatedAt: string
  options:
    ImageGenerationOptions | VideoGenerationOptions | TtsGenerationOptions | SttGenerationOptions
  assets: MediaAsset[]
  inputAudio?: PersistedAudioInput
  resultText?: string
  costUsd?: number
  error?: string
  remoteJobId?: string
  pollingUrl?: string
}

export interface SessionDocument {
  id: string
  title: string
  isDefaultTitle: boolean
  createdAt: string
  updatedAt: string
  item: GenerationItem | null
}

export interface SessionSummary {
  id: string
  title: string
  isDefaultTitle: boolean
  createdAt: string
  updatedAt: string
  hasItem: boolean
  mediaKind?: MediaKind
  status?: GenerationStatus
  preview: string
}

export interface DeleteSessionResult {
  deleted: boolean
  replacement?: SessionDocument
}

export interface SidebarState {
  open: boolean
  width?: number
}

export interface BootstrapPayload {
  settings: AppSettings
  sessions: SessionSummary[]
  currentSession: SessionDocument
  hasApiKey: boolean
  apiKeySource: ApiProviderKeySource | null
  models: Record<MediaKind, MediaModel[]>
  sidebar: SidebarState | null
  platform: DesktopPlatform
  version: string
}

export interface SessionUpdatedEvent {
  session: SessionDocument
  summary: SessionSummary
}

export interface AppErrorEvent {
  context: MediaKind | 'storage' | 'system'
  message: string
  recoverable: boolean
}

export interface RendererLogEntry {
  level: LogLevel
  module: string
  message: string
  details?: string
}

export interface UpdateStateEvent {
  state: 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'up-to-date' | 'error'
  version?: string
  percent?: number
  releaseNotes?: string
  message?: string
  pageUrl?: string
}
