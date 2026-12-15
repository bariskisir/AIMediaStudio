import type {
  ApiBalance,
  ApiKeySaveResult,
  ApiProviderKeySource,
  AppErrorEvent,
  AppSettings,
  AppSettingsPatch,
  AudioInputSelection,
  BootstrapPayload,
  DeleteSessionResult,
  GenerateRequest,
  MediaModel,
  MediaKind,
  ReferenceImage,
  RendererLogEntry,
  ResolvedTheme,
  SessionDocument,
  SessionUpdatedEvent,
  SidebarState,
  UpdateStateEvent,
} from './types'

export enum IpcChannel {
  AppBootstrap = 'app:bootstrap',
  SettingsSave = 'settings:save',
  ApiKeySave = 'api-key:save',
  ApiKeyDelete = 'api-key:delete',
  ApiKeyBalance = 'api-key:balance',
  ModelsGet = 'models:get',
  ReferencesSelect = 'references:select',
  ReferencesRelease = 'references:release',
  AudioInputSelect = 'audio-input:select',
  AudioInputRelease = 'audio-input:release',
  GenerationStart = 'generation:start',
  SessionCreate = 'session:create',
  SessionGet = 'session:get',
  SessionRename = 'session:rename',
  SessionDelete = 'session:delete',
  SessionExport = 'session:export',
  MediaSave = 'media:save',
  MediaShowInFolder = 'media:show-in-folder',
  ClipboardWrite = 'clipboard:write',
  WindowAlwaysOnTop = 'window:always-on-top',
  WindowSetOpacity = 'window:set-opacity',
  WindowGetOpacity = 'window:get-opacity',
  WindowMinimize = 'window:minimize',
  WindowToggleMaximize = 'window:toggle-maximize',
  WindowClose = 'window:close',
  WindowIsMaximized = 'window:is-maximized',
  WindowSidebarStateSet = 'window:sidebar-state-set',
  ThemeSet = 'theme:set',
  ShellOpenExternal = 'shell:open-external',
  LogsOpenDirectory = 'logs:open-directory',
  LogWrite = 'logs:write',
  UpdatesCheck = 'updates:check',
  UpdatesInstall = 'updates:install',
  SessionUpdated = 'event:session-updated',
  AppError = 'event:error',
  UpdateState = 'event:update-state',
  WindowMaximizedChanged = 'event:window-maximized-changed',
  SettingsOpenRequested = 'event:settings-open-requested',
}

export interface AIMediaStudioApi {
  bootstrap(): Promise<BootstrapPayload>
  saveSettings(patch: AppSettingsPatch): Promise<AppSettings>
  saveApiKey(apiKey: string): Promise<ApiKeySaveResult>
  deleteApiKey(): Promise<ApiProviderKeySource | null>
  getApiBalance(): Promise<ApiBalance[]>
  getModels(kind: MediaKind, refresh?: boolean): Promise<MediaModel[]>
  selectReferenceImages(kind: Extract<MediaKind, 'image' | 'video'>): Promise<ReferenceImage[]>
  releaseReferenceImages(tokens: string[]): Promise<void>
  selectAudioInput(): Promise<AudioInputSelection | null>
  releaseAudioInput(token: string): Promise<void>
  generate(request: GenerateRequest): Promise<SessionDocument>
  createSession(): Promise<SessionDocument>
  getSession(id: string): Promise<SessionDocument>
  renameSession(id: string, title: string): Promise<SessionDocument>
  deleteSession(id: string): Promise<DeleteSessionResult>
  exportSession(id: string): Promise<boolean>
  saveMedia(sessionId: string, assetId: string): Promise<boolean>
  showMediaInFolder(sessionId: string, assetId: string): Promise<void>
  copyText(text: string): Promise<void>
  setAlwaysOnTop(enabled: boolean): Promise<void>
  setWindowOpacity(opacity: number): Promise<number>
  getWindowOpacity(): Promise<number>
  minimizeWindow(): Promise<void>
  toggleMaximizeWindow(): Promise<boolean>
  closeWindow(): Promise<void>
  isWindowMaximized(): Promise<boolean>
  setSidebarState(state: SidebarState): Promise<void>
  setTheme(theme: ResolvedTheme): Promise<void>
  openExternal(url: string): Promise<void>
  openLogsDirectory(): Promise<void>
  writeLog(entry: RendererLogEntry): void
  checkForUpdates(): Promise<void>
  installUpdate(): Promise<void>
  onSessionUpdated(listener: (event: SessionUpdatedEvent) => void): () => void
  onError(listener: (event: AppErrorEvent) => void): () => void
  onUpdateState(listener: (event: UpdateStateEvent) => void): () => void
  onWindowMaximizedChange(listener: (maximized: boolean) => void): () => void
  onSettingsOpenRequested(listener: () => void): () => void
}
