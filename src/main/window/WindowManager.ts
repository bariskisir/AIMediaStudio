import { renameSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { APP_NAME } from '@shared/appInfo'
import type { SidebarState } from '@shared/types'
import { app, BrowserWindow, screen } from 'electron'
import type { AppLogger } from '../logging/Logger'
import { isTrustedRendererNavigation } from './NavigationPolicy'
import {
  fitWindowBoundsToDisplays,
  type PersistedWindowState,
  parsePersistedWindowState,
} from './WindowState'

const REVEAL_WINDOW_FALLBACK_MS = 250

export class WindowManager {
  private mainWindow: BrowserWindow | null = null
  private readonly rendererPath = join(__dirname, '../renderer/index.html')
  private readonly statePath: string
  private state: PersistedWindowState | null = null
  private stateSaveTimer: ReturnType<typeof setTimeout> | null = null
  private logger: AppLogger | null = null

  public constructor(dataRoot: string) {
    this.statePath = join(dataRoot, 'window-state.json')
  }

  public getMainWindow(): BrowserWindow | null {
    return this.mainWindow && !this.mainWindow.isDestroyed() ? this.mainWindow : null
  }

  public getSidebarState(): SidebarState | null {
    if (!this.state?.sidebar) return null
    return {
      open: this.state.sidebar.open,
      ...(this.state.sidebar.width !== undefined ? { width: this.state.sidebar.width } : {}),
    }
  }

  public setSidebarState(sidebar: SidebarState): void {
    if (!this.state) return
    this.state = {
      ...this.state,
      sidebar: {
        open: sidebar.open,
        ...(sidebar.width !== undefined ? { width: sidebar.width } : {}),
      },
    }
    this.scheduleStatePersistence()
  }

  public async createWindow(
    logger: AppLogger,
    beforeLoad?: (window: BrowserWindow) => void,
    startMinimized = false,
  ): Promise<BrowserWindow> {
    this.logger = logger
    const storedState = await this.loadWindowState()
    const restoredBounds = storedState
      ? fitWindowBoundsToDisplays(
          storedState.bounds,
          screen.getAllDisplays().map((display) => display.workArea),
        )
      : null
    const window = new BrowserWindow({
      ...(restoredBounds ?? { width: 1180, height: 760 }),
      minWidth: 450,
      minHeight: 300,
      show: false,
      backgroundColor: '#181818',
      title: APP_NAME,
      ...(process.platform === 'darwin'
        ? {
            titleBarStyle: 'hidden' as const,
            titleBarOverlay: { color: '#1f1f1f', symbolColor: '#ffffff99', height: 42 },
          }
        : { frame: false }),
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        devTools: !app.isPackaged,
        partition: `${app.name}-session`,
      },
    })
    this.mainWindow = window
    this.state = {
      revision: 1,
      bounds: restoredBounds ?? window.getBounds(),
      maximized: storedState?.maximized ?? false,
      fullScreen: storedState?.fullScreen ?? false,
      sidebar: storedState?.sidebar,
    }
    this.configureRendererDiagnostics(window, logger)
    this.configureSecurity(window)
    this.configureWindowStatePersistence(window)
    const revealWindow = (): void => {
      if (window.isDestroyed() || window.isVisible()) return
      if (startMinimized) window.hide()
      else window.show()
    }
    window.once('ready-to-show', () => {
      if (storedState?.fullScreen) window.setFullScreen(true)
      else if (storedState?.maximized) window.maximize()
      revealWindow()
    })
    window.webContents.on('did-finish-load', () =>
      setTimeout(revealWindow, REVEAL_WINDOW_FALLBACK_MS),
    )
    window.once('closed', () => {
      if (this.stateSaveTimer) clearTimeout(this.stateSaveTimer)
      this.stateSaveTimer = null
      if (this.mainWindow === window) this.mainWindow = null
    })
    beforeLoad?.(window)
    await this.loadRenderer(window)
    return window
  }

  private async loadWindowState(): Promise<PersistedWindowState | null> {
    try {
      return parsePersistedWindowState(
        JSON.parse(await readFile(this.statePath, 'utf8')) as unknown,
      )
    } catch {
      return null
    }
  }

  private configureWindowStatePersistence(window: BrowserWindow): void {
    window.on('move', () => this.scheduleWindowStateSave(window))
    window.on('resize', () => this.scheduleWindowStateSave(window))
    window.on('maximize', () => this.scheduleWindowStateSave(window))
    window.on('unmaximize', () => this.scheduleWindowStateSave(window))
    window.on('enter-full-screen', () => this.scheduleWindowStateSave(window))
    window.on('leave-full-screen', () => this.scheduleWindowStateSave(window))
    window.on('close', () => {
      if (this.stateSaveTimer) clearTimeout(this.stateSaveTimer)
      this.stateSaveTimer = null
      this.captureWindowState(window)
      this.persistWindowState()
    })
  }

  private scheduleWindowStateSave(window: BrowserWindow): void {
    this.captureWindowState(window)
    this.scheduleStatePersistence(() => this.captureWindowState(window))
  }

  private scheduleStatePersistence(capture?: () => void): void {
    if (this.stateSaveTimer) clearTimeout(this.stateSaveTimer)
    this.stateSaveTimer = setTimeout(() => {
      this.stateSaveTimer = null
      capture?.()
      this.persistWindowState()
    }, 250)
  }

  private captureWindowState(window: BrowserWindow): void {
    if (window.isDestroyed()) return
    const maximized = window.isMaximized()
    const fullScreen = window.isFullScreen()
    const bounds =
      maximized || fullScreen
        ? (this.state?.bounds ?? window.getNormalBounds())
        : window.getBounds()
    this.state = {
      revision: 1,
      bounds,
      maximized,
      fullScreen,
      sidebar: this.state?.sidebar,
    }
  }

  private persistWindowState(): void {
    if (!this.state) return
    const temporaryPath = `${this.statePath}.tmp`
    try {
      writeFileSync(temporaryPath, `${JSON.stringify(this.state, null, 2)}\n`, 'utf8')
      renameSync(temporaryPath, this.statePath)
    } catch (error) {
      this.logger?.warn('WindowManager', 'Window state could not be persisted.', error)
    }
  }

  private configureRendererDiagnostics(window: BrowserWindow, logger: AppLogger): void {
    window.webContents.on(
      'did-fail-load',
      (_event, errorCode, errorDescription, validatedUrl, isMainFrame) => {
        if (!isMainFrame) return
        logger.error('WindowManager', 'Renderer document failed to load.', {
          errorCode,
          errorDescription,
          validatedUrl,
        })
      },
    )
    window.webContents.on('preload-error', (_event, preloadPath, error) => {
      logger.error('WindowManager', 'Renderer preload failed.', { preloadPath, error })
    })
    window.webContents.on('render-process-gone', (_event, details) => {
      logger.error('WindowManager', 'Renderer process exited unexpectedly.', details)
    })
    window.webContents.on('console-message', (details) => {
      if (details.level !== 'error') return
      logger.error('RendererConsole', details.message, {
        source: details.sourceId,
        line: details.lineNumber,
      })
    })
    window.webContents.on('did-finish-load', () => {
      setTimeout(() => void this.verifyRendererMounted(window, logger), 1_000)
    })
  }

  private async verifyRendererMounted(window: BrowserWindow, logger: AppLogger): Promise<void> {
    if (window.isDestroyed()) return
    try {
      const childCount = await window.webContents.executeJavaScript(
        "document.getElementById('root')?.childElementCount ?? 0",
        true,
      )
      if (childCount === 0) {
        logger.error('WindowManager', 'Renderer finished loading without mounting the application.')
      }
    } catch (error) {
      logger.error('WindowManager', 'Renderer health check failed.', error)
    }
  }

  private async loadRenderer(window: BrowserWindow): Promise<void> {
    const developmentUrl = process.env.VITE_DEV_SERVER_URL
    if (developmentUrl) await window.loadURL(developmentUrl)
    else await window.loadFile(this.rendererPath)
  }

  private configureSecurity(window: BrowserWindow): void {
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    window.webContents.on('will-navigate', (event, url) => {
      if (!this.isTrustedRendererUrl(url)) event.preventDefault()
    })
  }

  private isTrustedRendererUrl(url: string): boolean {
    return isTrustedRendererNavigation(url, this.rendererPath, process.env.VITE_DEV_SERVER_URL)
  }
}
