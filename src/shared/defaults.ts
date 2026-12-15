import {
  PAGE_ZOOM_LIMITS,
  WINDOW_OPACITY_LIMITS,
  WORKSPACE_INPUT_PERCENT_LIMITS,
} from './constants'
import type { AppSettings } from './types'

export const DEFAULT_SETTINGS: AppSettings = {
  settingsRevision: 2,
  uiLanguage: 'en',
  theme: 'system',
  accentColor: 'default',
  pageZoom: PAGE_ZOOM_LIMITS.default,
  workspaceInputPercent: WORKSPACE_INPUT_PERCENT_LIMITS.default,
  timeFormat: '24-hour',
  generationMode: 'image',
  image: {
    provider: 'openrouter',
    providers: {
      openrouter: {
        modelId: '',
        resolution: '1K',
        aspectRatio: '1:1',
        quality: 'auto',
        outputFormat: 'png',
        count: 1,
        background: 'auto',
        outputCompression: 90,
        seed: null,
      },
    },
  },
  video: {
    provider: 'openrouter',
    providers: {
      openrouter: {
        modelId: '',
        duration: 5,
        resolution: '720p',
        aspectRatio: '16:9',
        size: '',
        generateAudio: true,
        seed: null,
      },
    },
  },
  tts: {
    provider: 'openrouter',
    providers: {
      openrouter: {
        modelId: '',
        voice: '',
        responseFormat: 'mp3',
        speed: 1,
      },
    },
  },
  stt: {
    provider: 'openrouter',
    providers: {
      openrouter: {
        modelId: '',
        language: '',
        temperature: 0,
      },
    },
  },
  alwaysOnTop: false,
  contentProtection: true,
  windowOpacity: WINDOW_OPACITY_LIMITS.default,
  trayIcon: 'default',
  showTaskbar: true,
  showTrayIcon: false,
  minimizeToTrayOnClose: false,
  startMinimized: false,
  autoUpdate: true,
  unattendedUpdates: false,
  telemetryEnabled: true,
  logLevel: 'info',
}
