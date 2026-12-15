import { copyFile, writeFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { APP_AUTHOR_URL } from '@shared/appInfo'
import { LOG_LEVELS, SIDEBAR_WIDTH_LIMITS, WINDOW_OPACITY_LIMITS } from '@shared/constants'
import { IpcChannel } from '@shared/ipc'
import {
  IMAGE_BACKGROUNDS,
  IMAGE_OUTPUT_FORMATS,
  IMAGE_QUALITIES,
  MEDIA_KINDS,
  TTS_OUTPUT_FORMATS,
} from '@shared/openrouter'
import type {
  AppSettingsPatch,
  BootstrapPayload,
  DesktopPlatform,
  GenerateRequest,
  MediaKind,
  MediaModel,
  UpdateStateEvent,
} from '@shared/types'
import {
  app,
  type BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  shell,
  type WebContents,
} from 'electron'
import { z } from 'zod'
import type { CredentialStore } from '../credentials/CredentialStore'
import type { Logger } from '../logging/Logger'
import type AudioInputService from '../services/AudioInputService'
import type GenerationService from '../services/GenerationService'
import type MediaAssetService from '../services/MediaAssetService'
import type OpenRouterAccountService from '../services/OpenRouterAccountService'
import type OpenRouterCatalogService from '../services/OpenRouterCatalogService'
import type ReferenceImageService from '../services/ReferenceImageService'
import { renderSessionMetadata } from '../sessions/SessionExporter'
import type { SessionStore } from '../sessions/SessionStore'
import { settingsPatchSchema } from '../settings/SettingsSchema'
import type { SettingsStore } from '../settings/SettingsStore'
import type { TrayManager } from '../tray/TrayManager'
import type { UpdateService } from '../updates/UpdateService'
import type { WindowManager } from '../window/WindowManager'

const mediaKindSchema = z.enum(MEDIA_KINDS)
const apiKeySchema = z.string().trim().min(20).max(512)
const idSchema = z.uuid()
const renameSchema = z.object({ id: idSchema, title: z.string().trim().min(1).max(200) })
const assetSchema = z.object({ sessionId: idSchema, assetId: idSchema })
const referenceRoleSchema = z.enum(['reference', 'first_frame', 'last_frame'])
const visualKindSchema = z.enum(['image', 'video'])
const generationSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('image'),
    prompt: z.string().trim().min(1).max(20_000),
    modelId: z.string().trim().min(1).max(200),
    options: z.object({
      resolution: z.string().max(32).optional(),
      aspectRatio: z.string().max(32).optional(),
      quality: z.enum(IMAGE_QUALITIES).optional(),
      outputFormat: z.enum(IMAGE_OUTPUT_FORMATS).optional(),
      count: z.number().int().min(1).max(10).optional(),
      background: z.enum(IMAGE_BACKGROUNDS).optional(),
      outputCompression: z.number().int().min(0).max(100).optional(),
      seed: z.number().int().min(0).max(2_147_483_647).optional(),
    }),
    references: z.array(z.object({ token: idSchema, role: referenceRoleSchema })).max(20),
    sessionId: idSchema.optional(),
  }),
  z.object({
    kind: z.literal('video'),
    prompt: z.string().trim().min(1).max(20_000),
    modelId: z.string().trim().min(1).max(200),
    options: z.object({
      duration: z.number().int().min(1).max(120).optional(),
      resolution: z.string().max(32).optional(),
      aspectRatio: z.string().max(32).optional(),
      size: z
        .string()
        .regex(/^\d+x\d+$/)
        .max(32)
        .optional(),
      generateAudio: z.boolean().optional(),
      seed: z.number().int().min(0).max(2_147_483_647).optional(),
    }),
    references: z.array(z.object({ token: idSchema, role: referenceRoleSchema })).max(2),
    sessionId: idSchema.optional(),
  }),
  z.object({
    kind: z.literal('tts'),
    prompt: z.string().trim().min(1).max(20_000),
    modelId: z.string().trim().min(1).max(200),
    options: z.object({
      voice: z.string().trim().max(200).optional(),
      responseFormat: z.enum(TTS_OUTPUT_FORMATS),
      speed: z.number().min(0.25).max(4).optional(),
    }),
    sessionId: idSchema.optional(),
  }),
  z.object({
    kind: z.literal('stt'),
    modelId: z.string().trim().min(1).max(200),
    options: z.object({
      language: z
        .string()
        .trim()
        .regex(/^[a-z]{2,3}(?:-[A-Z]{2})?$/)
        .max(12)
        .optional(),
      temperature: z.number().min(0).max(1).optional(),
    }),
    audio: z.union([
      z.object({ token: idSchema }).strict(),
      z.object({ sourceSessionId: idSchema }).strict(),
    ]),
    sessionId: idSchema.optional(),
  }),
])
const rendererLogSchema = z.object({
  level: z.enum(LOG_LEVELS),
  module: z.string().trim().min(1).max(100),
  message: z.string().trim().min(1).max(1_000),
  details: z.string().max(8_000).optional(),
})
const sidebarStateSchema = z.object({
  open: z.boolean(),
  width: z.number().int().min(SIDEBAR_WIDTH_LIMITS.min).max(SIDEBAR_WIDTH_LIMITS.max).optional(),
})

const TRUSTED_EXTERNAL_ORIGINS = new Set([
  'https://openrouter.ai',
  'https://github.com',
  APP_AUTHOR_URL,
])

const toDesktopPlatform = (platform: NodeJS.Platform): DesktopPlatform => {
  if (platform === 'darwin' || platform === 'linux') return platform
  return 'win32'
}

export interface IpcServices {
  settingsStore: SettingsStore
  sessionStore: SessionStore
  credentials: CredentialStore
  account: OpenRouterAccountService
  catalog: OpenRouterCatalogService
  references: ReferenceImageService
  audioInputs: AudioInputService
  assets: MediaAssetService
  generation: GenerationService
  tray: TrayManager
  updater: UpdateService
  logger: Logger
  windowManager: WindowManager
}

export const removeIpcHandlers = (): void => {
  for (const channel of Object.values(IpcChannel)) ipcMain.removeHandler(channel)
  ipcMain.removeAllListeners(IpcChannel.LogWrite)
}

export const registerIpc = (window: BrowserWindow, services: IpcServices): void => {
  removeIpcHandlers()

  const assertSender = (sender: WebContents): void => {
    if (sender.id !== window.webContents.id) throw new Error('Untrusted IPC sender.')
  }

  const send = <T>(channel: IpcChannel, payload: T): void => {
    if (!window.isDestroyed()) window.webContents.send(channel, payload)
  }

  services.updater.initialize((event: UpdateStateEvent) => send(IpcChannel.UpdateState, event))
  window.on('maximize', () => send(IpcChannel.WindowMaximizedChanged, true))
  window.on('unmaximize', () => send(IpcChannel.WindowMaximizedChanged, false))

  ipcMain.handle(IpcChannel.AppBootstrap, async (event): Promise<BootstrapPayload> => {
    assertSender(event.sender)
    const [settings, hasApiKey, apiKeySource] = await Promise.all([
      services.settingsStore.loadSettings(),
      services.credentials.hasApiKey(),
      services.credentials.getApiKeySource(),
    ])
    window.setAlwaysOnTop(settings.alwaysOnTop)
    window.webContents.setZoomFactor(settings.pageZoom)
    window.setContentProtection(settings.contentProtection)
    window.setOpacity(settings.windowOpacity)
    window.setSkipTaskbar(!settings.showTaskbar)
    if (process.platform === 'linux') {
      settings.showTrayIcon = false
      settings.minimizeToTrayOnClose = false
      settings.startMinimized = false
      settings.showTaskbar = true
    }
    const [image = [], video = [], tts = [], stt = []] = await Promise.all(
      MEDIA_KINDS.map((kind) => services.catalog.getModels(kind).catch((): MediaModel[] => [])),
    )
    let sessions = await services.sessionStore.listSessions()
    if (sessions.length === 0) {
      await services.sessionStore.createSession()
      sessions = await services.sessionStore.listSessions()
    }
    const firstSession = sessions[0]
    if (!firstSession) throw new Error('Generation workspace could not be initialized.')
    return {
      settings,
      sessions,
      currentSession: await services.sessionStore.getSession(firstSession.id),
      hasApiKey,
      apiKeySource,
      models: { image, video, tts, stt },
      sidebar: services.windowManager.getSidebarState(),
      platform: toDesktopPlatform(process.platform),
      version: app.getVersion(),
    }
  })

  ipcMain.handle(IpcChannel.SettingsSave, async (event, input: unknown) => {
    assertSender(event.sender)
    const patch = settingsPatchSchema.parse(input) as AppSettingsPatch
    if (process.platform === 'linux') {
      delete patch.showTrayIcon
      delete patch.minimizeToTrayOnClose
      delete patch.startMinimized
      delete patch.showTaskbar
    }
    const saved = await services.settingsStore.updateSettings(patch)
    window.setAlwaysOnTop(saved.alwaysOnTop)
    window.setContentProtection(saved.contentProtection)
    window.setOpacity(saved.windowOpacity)
    window.setSkipTaskbar(!saved.showTaskbar)
    window.webContents.setZoomFactor(saved.pageZoom)
    services.tray.applySettings(saved)
    services.updater.applySettings(saved)
    services.logger.setLevel(saved.logLevel)
    return saved
  })

  ipcMain.handle(IpcChannel.ApiKeySave, async (event, input: unknown) => {
    assertSender(event.sender)
    const apiKey = apiKeySchema.parse(input)
    const balance = await services.account.verifyAndGetBalance(apiKey)
    await services.credentials.saveApiKey(apiKey)
    const models = await Promise.all(
      MEDIA_KINDS.map((kind) => services.catalog.getModels(kind, true).catch(() => [])),
    )
    return {
      balance,
      models: {
        image: models[0] ?? [],
        video: models[1] ?? [],
        tts: models[2] ?? [],
        stt: models[3] ?? [],
      },
    }
  })

  ipcMain.handle(IpcChannel.ApiKeyDelete, async (event) => {
    assertSender(event.sender)
    return services.credentials.deleteApiKey()
  })

  ipcMain.handle(IpcChannel.ApiKeyBalance, async (event) => {
    assertSender(event.sender)
    const apiKey = await services.credentials.getApiKey()
    return apiKey ? services.account.getBalance(apiKey) : []
  })

  ipcMain.handle(IpcChannel.ModelsGet, async (event, kindInput: unknown, refreshInput: unknown) => {
    assertSender(event.sender)
    return services.catalog.getModels(
      mediaKindSchema.parse(kindInput) as MediaKind,
      Boolean(refreshInput),
    )
  })

  ipcMain.handle(IpcChannel.ReferencesSelect, async (event, kindInput: unknown) => {
    assertSender(event.sender)
    const kind = visualKindSchema.parse(kindInput)
    const result = await dialog.showOpenDialog(window, {
      title: kind === 'image' ? 'Select reference images' : 'Select frame images',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }],
    })
    return result.canceled ? [] : services.references.registerPaths(result.filePaths, kind)
  })

  ipcMain.handle(IpcChannel.ReferencesRelease, (event, tokensInput: unknown) => {
    assertSender(event.sender)
    services.references.release(z.array(idSchema).max(100).parse(tokensInput))
  })

  ipcMain.handle(IpcChannel.AudioInputSelect, async (event) => {
    assertSender(event.sender)
    const result = await dialog.showOpenDialog(window, {
      title: 'Select audio to transcribe',
      properties: ['openFile'],
      filters: [{ name: 'Audio', extensions: ['wav', 'mp3', 'flac', 'm4a', 'ogg', 'webm', 'aac'] }],
    })
    const path = result.filePaths[0]
    return result.canceled || !path ? null : services.audioInputs.registerPath(path)
  })

  ipcMain.handle(IpcChannel.AudioInputRelease, (event, tokenInput: unknown) => {
    assertSender(event.sender)
    services.audioInputs.release(idSchema.parse(tokenInput))
  })

  ipcMain.handle(IpcChannel.GenerationStart, async (event, input: unknown) => {
    assertSender(event.sender)
    return services.generation.generate(generationSchema.parse(input) as GenerateRequest)
  })

  ipcMain.handle(IpcChannel.SessionCreate, async (event) => {
    assertSender(event.sender)
    return services.sessionStore.createSession()
  })

  ipcMain.handle(IpcChannel.SessionGet, async (event, input: unknown) => {
    assertSender(event.sender)
    return services.sessionStore.getSession(idSchema.parse(input))
  })

  ipcMain.handle(IpcChannel.SessionRename, async (event, input: unknown) => {
    assertSender(event.sender)
    const value = renameSchema.parse(input)
    return services.sessionStore.renameSession(value.id, value.title)
  })

  ipcMain.handle(IpcChannel.SessionDelete, async (event, input: unknown) => {
    assertSender(event.sender)
    return services.sessionStore.deleteSession(idSchema.parse(input))
  })

  ipcMain.handle(IpcChannel.SessionExport, async (event, input: unknown) => {
    assertSender(event.sender)
    const session = await services.sessionStore.getSession(idSchema.parse(input))
    const result = await dialog.showSaveDialog(window, {
      title: 'Export generation metadata',
      defaultPath: `${session.title.replace(/[<>:"/\\|?*]/g, '-')}.json`,
      filters: [{ name: 'JSON', extensions: ['json'] }],
    })
    if (result.canceled || !result.filePath) return false
    await writeFile(result.filePath, renderSessionMetadata(session), 'utf8')
    return true
  })

  ipcMain.handle(IpcChannel.MediaSave, async (event, input: unknown) => {
    assertSender(event.sender)
    const value = assetSchema.parse(input)
    const source = await services.assets.resolveAsset(value.sessionId, value.assetId)
    const result = await dialog.showSaveDialog(window, {
      title: 'Save generated media',
      defaultPath: basename(source),
    })
    if (result.canceled || !result.filePath) return false
    await copyFile(source, result.filePath)
    return true
  })

  ipcMain.handle(IpcChannel.MediaShowInFolder, async (event, input: unknown) => {
    assertSender(event.sender)
    const value = assetSchema.parse(input)
    shell.showItemInFolder(await services.assets.resolveAsset(value.sessionId, value.assetId))
  })

  ipcMain.handle(IpcChannel.ClipboardWrite, (event, input: unknown) => {
    assertSender(event.sender)
    clipboard.writeText(z.string().max(1_000_000).parse(input))
  })

  ipcMain.handle(IpcChannel.WindowAlwaysOnTop, (event, input: unknown) => {
    assertSender(event.sender)
    window.setAlwaysOnTop(z.boolean().parse(input))
  })

  ipcMain.handle(IpcChannel.WindowSetOpacity, (event, input: unknown) => {
    assertSender(event.sender)
    const opacity = Number(input)
    if (!Number.isFinite(opacity)) throw new Error('Invalid window opacity.')
    const clamped = Math.min(
      WINDOW_OPACITY_LIMITS.max,
      Math.max(WINDOW_OPACITY_LIMITS.min, opacity),
    )
    window.setOpacity(clamped)
    return clamped
  })

  ipcMain.handle(IpcChannel.WindowGetOpacity, (event) => {
    assertSender(event.sender)
    return window.getOpacity()
  })

  ipcMain.handle(IpcChannel.WindowMinimize, (event) => {
    assertSender(event.sender)
    window.minimize()
  })

  ipcMain.handle(IpcChannel.WindowToggleMaximize, (event) => {
    assertSender(event.sender)
    if (window.isMaximized()) {
      window.unmaximize()
      return false
    }
    window.maximize()
    return true
  })

  ipcMain.handle(IpcChannel.WindowClose, (event) => {
    assertSender(event.sender)
    window.close()
  })

  ipcMain.handle(IpcChannel.WindowIsMaximized, (event) => {
    assertSender(event.sender)
    return window.isMaximized()
  })

  ipcMain.handle(IpcChannel.WindowSidebarStateSet, (event, input: unknown) => {
    assertSender(event.sender)
    const value = sidebarStateSchema.parse(input)
    services.windowManager.setSidebarState(
      value.width === undefined ? { open: value.open } : { open: value.open, width: value.width },
    )
  })

  ipcMain.handle(IpcChannel.ThemeSet, (event, theme: unknown) => {
    assertSender(event.sender)
    if (theme !== 'light' && theme !== 'dark') throw new Error('Invalid theme.')
    if (process.platform === 'darwin') {
      window.setTitleBarOverlay({
        color: theme === 'dark' ? '#1f1f1f' : '#f4f4f4',
        symbolColor: theme === 'dark' ? '#ffffff99' : '#00000099',
        height: 42,
      })
    }
  })

  ipcMain.handle(IpcChannel.ShellOpenExternal, async (event, input: unknown) => {
    assertSender(event.sender)
    const url = new URL(z.url().parse(input))
    if (!TRUSTED_EXTERNAL_ORIGINS.has(url.origin)) throw new Error('This URL is not allowed.')
    await shell.openExternal(url.toString())
  })

  ipcMain.handle(IpcChannel.LogsOpenDirectory, async (event) => {
    assertSender(event.sender)
    const error = await shell.openPath(services.logger.getLogsDirectory())
    if (error) throw new Error(error)
  })

  ipcMain.on(IpcChannel.LogWrite, (event, input: unknown) => {
    assertSender(event.sender)
    const parsed = rendererLogSchema.safeParse(input)
    if (!parsed.success) return
    services.logger.writeRenderer({
      level: parsed.data.level,
      module: parsed.data.module,
      message: parsed.data.message,
      ...(parsed.data.details === undefined ? {} : { details: parsed.data.details }),
    })
  })

  ipcMain.handle(IpcChannel.UpdatesCheck, async (event) => {
    assertSender(event.sender)
    await services.updater.checkForUpdates()
  })

  ipcMain.handle(IpcChannel.UpdatesInstall, async (event) => {
    assertSender(event.sender)
    await services.updater.quitAndInstall()
  })
}
