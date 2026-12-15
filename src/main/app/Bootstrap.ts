import { join } from 'node:path'
import { APP_ID, APP_NAME } from '@shared/appInfo'
import { IpcChannel } from '@shared/ipc'
import { app, BrowserWindow, Menu } from 'electron'
import { configureApplicationPaths } from './ApplicationPaths'
import { CredentialStore } from '../credentials/CredentialStore'
import { registerIpc } from '../ipc/registerIpc'
import { Logger } from '../logging/Logger'
import { ensureNodeTrustsSystemCertificates } from '../net/TlsCertificates'
import AudioInputService from '../services/AudioInputService'
import GenerationService from '../services/GenerationService'
import MediaAssetService from '../services/MediaAssetService'
import MediaProtocolService from '../services/MediaProtocolService'
import OpenRouterAccountService from '../services/OpenRouterAccountService'
import OpenRouterCatalogService from '../services/OpenRouterCatalogService'
import OpenRouterMediaService from '../services/OpenRouterMediaService'
import ReferenceImageService from '../services/ReferenceImageService'
import { SessionStore } from '../sessions/SessionStore'
import { SettingsStore } from '../settings/SettingsStore'
import { TelemetryService } from '../telemetry/TelemetryService'
import { TrayManager } from '../tray/TrayManager'
import { UpdateService } from '../updates/UpdateService'
import { WindowManager } from '../window/WindowManager'

export const runApplication = (): void => {
  app.setName(APP_NAME)
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null)
  if (process.platform === 'win32') {
    app.setAppUserModelId(app.isPackaged ? APP_ID : APP_NAME)
  }

  const paths = configureApplicationPaths()
  ensureNodeTrustsSystemCertificates()

  const windowManager = new WindowManager(paths.dataRoot)
  const telemetry = new TelemetryService(paths.dataRoot)
  const hasSingleInstanceLock = app.requestSingleInstanceLock()

  let activeLogger: Logger | null = null
  let activeTray: TrayManager | null = null

  const openApplicationWindow = async (): Promise<void> => {
    const settingsStore = new SettingsStore(paths.dataRoot)
    const sessionStore = new SessionStore(paths.dataRoot)
    await Promise.all([settingsStore.initialize(), sessionStore.initialize()])
    const settings = await settingsStore.loadSettings()

    const logger = new Logger(paths.logsRoot, settings.logLevel)
    activeLogger = logger

    void telemetry
      .trackStartup({
        appName: APP_NAME,
        enabled: settings.telemetryEnabled,
        version: app.getVersion(),
        platform: process.platform,
        locale: settings.uiLanguage,
      })
      .catch((error: unknown) => {
        logger.warn('TelemetryService', 'Startup telemetry could not be sent.', error)
      })

    const send = <T>(channel: IpcChannel, payload: T): void => {
      windowManager.getMainWindow()?.webContents.send(channel, payload)
    }

    const credentials = new CredentialStore(join(paths.dataRoot, 'credentials.json'))
    const account = new OpenRouterAccountService()
    const catalog = new OpenRouterCatalogService(paths.dataRoot, logger)
    const references = new ReferenceImageService()
    const audioInputs = new AudioInputService()
    const assets = new MediaAssetService(sessionStore)
    const openRouter = new OpenRouterMediaService()
    const mediaProtocol = new MediaProtocolService(assets, references)
    const updater = new UpdateService(logger)
    const generation = new GenerationService(
      sessionStore,
      credentials,
      catalog,
      references,
      audioInputs,
      assets,
      openRouter,
      {
        onUpdated: (event) => send(IpcChannel.SessionUpdated, event),
        onError: (event) => send(IpcChannel.AppError, event),
      },
      logger,
    )

    await windowManager.createWindow(
      logger,
      (window) => {
        mediaProtocol.attach(window.webContents.session)
        window.setAlwaysOnTop(settings.alwaysOnTop)
        window.setContentProtection(settings.contentProtection)
        window.setOpacity(settings.windowOpacity)
        window.setSkipTaskbar(process.platform === 'linux' ? false : !settings.showTaskbar)
        activeTray?.dispose()
        const tray = new TrayManager(window, settings, logger)
        activeTray = tray
        window.on('close', (event) => {
          if (!tray.shouldMinimizeOnClose()) return
          event.preventDefault()
          window.hide()
        })
        registerIpc(window, {
          settingsStore,
          sessionStore,
          credentials,
          account,
          catalog,
          references,
          audioInputs,
          assets,
          generation,
          tray,
          updater,
          logger,
          windowManager,
        })
      },
      settings.showTrayIcon && settings.startMinimized,
    )

    void generation.resumePendingJobs().catch((error: unknown) => {
      logger.warn('Application', 'Pending media jobs could not be resumed.', error)
    })

    logger.info('Application', 'AI Media Studio desktop started.', {
      version: app.getVersion(),
      platform: process.platform,
    })

    if (settings.autoUpdate && app.isPackaged) {
      void updater.checkForUpdates().catch((error: unknown) => {
        logger.warn('Application', 'Startup update check failed.', error)
      })
    }
  }

  const reopenApplicationWindow = (): void => {
    void openApplicationWindow().catch((error: unknown) => {
      activeLogger?.error('Application', 'Application window could not be reopened.', error)
    })
  }

  process.on('uncaughtException', (error) =>
    activeLogger?.error('Application', 'Uncaught exception.', error),
  )
  process.on('unhandledRejection', (error) =>
    activeLogger?.error('Application', 'Unhandled rejection.', error),
  )

  if (!hasSingleInstanceLock) {
    app.quit()
    return
  }

  app.on('second-instance', () => {
    const window = windowManager.getMainWindow()
    if (!window) return
    window.show()
    if (window.isMinimized()) window.restore()
    window.focus()
  })

  void app
    .whenReady()
    .then(async () => {
      await openApplicationWindow()
      app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) reopenApplicationWindow()
      })
    })
    .catch((error: unknown) => {
      activeLogger?.error('Application', 'Application initialization failed.', error)
      app.quit()
    })

  app.on('before-quit', () => activeTray?.prepareToQuit())

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
