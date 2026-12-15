import {
  IMAGE_BACKGROUNDS,
  IMAGE_OUTPUT_FORMATS,
  IMAGE_QUALITIES,
  MEDIA_KINDS,
  TTS_OUTPUT_FORMATS,
} from '@shared/openrouter'
import { DEFAULT_SETTINGS } from '@shared/defaults'
import {
  ACCENT_COLORS,
  APP_LOCALES,
  LOG_LEVELS,
  PAGE_ZOOM_LIMITS,
  THEME_MODES,
  TIME_FORMATS,
  TRAY_ICON_PRESETS,
  WINDOW_OPACITY_LIMITS,
  WORKSPACE_INPUT_PERCENT_LIMITS,
} from '@shared/constants'
import type { AppSettings } from '@shared/types'
import { z } from 'zod'

const nullableSeedSchema = z.number().int().min(0).max(2_147_483_647).nullable()

const imageProviderSettingsSchema = z.object({
  modelId: z.string().trim().max(200),
  resolution: z.string().trim().min(1).max(32),
  aspectRatio: z.string().trim().min(1).max(32),
  quality: z.enum(IMAGE_QUALITIES),
  outputFormat: z.enum(IMAGE_OUTPUT_FORMATS),
  count: z.number().int().min(1).max(10),
  background: z.enum(IMAGE_BACKGROUNDS),
  outputCompression: z.number().int().min(0).max(100),
  seed: nullableSeedSchema,
})

const videoProviderSettingsSchema = z.object({
  modelId: z.string().trim().max(200),
  duration: z.number().int().min(1).max(120),
  resolution: z.string().trim().min(1).max(32),
  aspectRatio: z.string().trim().min(1).max(32),
  size: z.string().trim().max(32),
  generateAudio: z.boolean(),
  seed: nullableSeedSchema,
})

const ttsProviderSettingsSchema = z.object({
  modelId: z.string().trim().max(200),
  voice: z.string().trim().max(200),
  responseFormat: z.enum(TTS_OUTPUT_FORMATS),
  speed: z.number().min(0.25).max(4),
})

const sttProviderSettingsSchema = z.object({
  modelId: z.string().trim().max(200),
  language: z
    .string()
    .trim()
    .regex(/^$|^[a-z]{2,3}(?:-[A-Z]{2})?$/)
    .max(12),
  temperature: z.number().min(0).max(1),
})

const settingsFieldsSchema = z.object({
  settingsRevision: z.literal(2),
  uiLanguage: z.enum(APP_LOCALES),
  theme: z.enum(THEME_MODES),
  accentColor: z.enum(ACCENT_COLORS),
  pageZoom: z.number().min(PAGE_ZOOM_LIMITS.min).max(PAGE_ZOOM_LIMITS.max),
  workspaceInputPercent: z
    .number()
    .min(WORKSPACE_INPUT_PERCENT_LIMITS.min)
    .max(WORKSPACE_INPUT_PERCENT_LIMITS.max),
  timeFormat: z.enum(TIME_FORMATS),
  generationMode: z.enum(MEDIA_KINDS),
  image: z.object({
    provider: z.literal('openrouter'),
    providers: z.object({ openrouter: imageProviderSettingsSchema }),
  }),
  video: z.object({
    provider: z.literal('openrouter'),
    providers: z.object({ openrouter: videoProviderSettingsSchema }),
  }),
  tts: z.object({
    provider: z.literal('openrouter'),
    providers: z.object({ openrouter: ttsProviderSettingsSchema }),
  }),
  stt: z.object({
    provider: z.literal('openrouter'),
    providers: z.object({ openrouter: sttProviderSettingsSchema }),
  }),
  alwaysOnTop: z.boolean(),
  contentProtection: z.boolean(),
  windowOpacity: z.number().min(WINDOW_OPACITY_LIMITS.min).max(WINDOW_OPACITY_LIMITS.max),
  trayIcon: z.enum(TRAY_ICON_PRESETS),
  showTaskbar: z.boolean(),
  showTrayIcon: z.boolean(),
  minimizeToTrayOnClose: z.boolean(),
  startMinimized: z.boolean(),
  autoUpdate: z.boolean(),
  unattendedUpdates: z.boolean(),
  telemetryEnabled: z.boolean(),
  logLevel: z.enum(LOG_LEVELS),
})

export const settingsSchema = settingsFieldsSchema.superRefine((settings, context) => {
  if (settings.minimizeToTrayOnClose && !settings.showTrayIcon) {
    context.addIssue({
      code: 'custom',
      path: ['minimizeToTrayOnClose'],
      message: 'Minimize to tray requires the tray icon to be enabled.',
    })
  }
  if (settings.startMinimized && !settings.showTrayIcon) {
    context.addIssue({
      code: 'custom',
      path: ['startMinimized'],
      message: 'Starting minimized requires the tray icon to be enabled.',
    })
  }
})

export const settingsPatchSchema = settingsFieldsSchema
  .omit({ settingsRevision: true, image: true, video: true, tts: true, stt: true })
  .partial()
  .extend({
    image: z
      .object({
        provider: z.literal('openrouter').optional(),
        providers: z
          .object({ openrouter: imageProviderSettingsSchema.partial().optional() })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
    video: z
      .object({
        provider: z.literal('openrouter').optional(),
        providers: z
          .object({ openrouter: videoProviderSettingsSchema.partial().optional() })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
    tts: z
      .object({
        provider: z.literal('openrouter').optional(),
        providers: z
          .object({ openrouter: ttsProviderSettingsSchema.partial().optional() })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
    stt: z
      .object({
        provider: z.literal('openrouter').optional(),
        providers: z
          .object({ openrouter: sttProviderSettingsSchema.partial().optional() })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine((patch) => Object.keys(patch).length > 0, 'At least one setting must be provided.')

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null

export const parsePersistedSettings = (input: unknown): AppSettings => {
  const source = asRecord(input)
  const revision = source?.settingsRevision
  if (revision !== 1 && revision !== 2) return structuredClone(DEFAULT_SETTINGS)
  const image = asRecord(source?.image)
  const video = asRecord(source?.video)
  const tts = asRecord(source?.tts)
  const stt = asRecord(source?.stt)
  const imageProviders = asRecord(image?.providers)
  const videoProviders = asRecord(video?.providers)
  const ttsProviders = asRecord(tts?.providers)
  const sttProviders = asRecord(stt?.providers)
  const parsed = settingsSchema.safeParse({
    ...structuredClone(DEFAULT_SETTINGS),
    ...source,
    settingsRevision: 2,
    image: {
      ...DEFAULT_SETTINGS.image,
      ...(image ?? {}),
      providers: {
        openrouter: {
          ...DEFAULT_SETTINGS.image.providers.openrouter,
          ...(asRecord(imageProviders?.openrouter) ?? {}),
        },
      },
    },
    video: {
      ...DEFAULT_SETTINGS.video,
      ...(video ?? {}),
      providers: {
        openrouter: {
          ...DEFAULT_SETTINGS.video.providers.openrouter,
          ...(asRecord(videoProviders?.openrouter) ?? {}),
        },
      },
    },
    tts: {
      ...DEFAULT_SETTINGS.tts,
      ...(tts ?? {}),
      providers: {
        openrouter: {
          ...DEFAULT_SETTINGS.tts.providers.openrouter,
          ...(asRecord(ttsProviders?.openrouter) ?? {}),
        },
      },
    },
    stt: {
      ...DEFAULT_SETTINGS.stt,
      ...(stt ?? {}),
      providers: {
        openrouter: {
          ...DEFAULT_SETTINGS.stt.providers.openrouter,
          ...(asRecord(sttProviders?.openrouter) ?? {}),
        },
      },
    },
  })
  return parsed.success ? parsed.data : structuredClone(DEFAULT_SETTINGS)
}
