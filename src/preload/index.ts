import { type AIMediaStudioApi, IpcChannel } from '@shared/ipc'
import type { AppErrorEvent, SessionUpdatedEvent, UpdateStateEvent } from '@shared/types'
import { contextBridge, type IpcRendererEvent, ipcRenderer } from 'electron'

const subscribe = <T>(channel: IpcChannel, listener: (payload: T) => void): (() => void) => {
  const handler = (_event: IpcRendererEvent, payload: T): void => listener(payload)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

const api: AIMediaStudioApi = {
  bootstrap: () => ipcRenderer.invoke(IpcChannel.AppBootstrap),
  saveSettings: (patch) => ipcRenderer.invoke(IpcChannel.SettingsSave, patch),
  saveApiKey: (apiKey) => ipcRenderer.invoke(IpcChannel.ApiKeySave, apiKey),
  deleteApiKey: () => ipcRenderer.invoke(IpcChannel.ApiKeyDelete),
  getApiBalance: () => ipcRenderer.invoke(IpcChannel.ApiKeyBalance),
  getModels: (kind, refresh = false) => ipcRenderer.invoke(IpcChannel.ModelsGet, kind, refresh),
  selectReferenceImages: (kind) => ipcRenderer.invoke(IpcChannel.ReferencesSelect, kind),
  releaseReferenceImages: (tokens) => ipcRenderer.invoke(IpcChannel.ReferencesRelease, tokens),
  selectAudioInput: () => ipcRenderer.invoke(IpcChannel.AudioInputSelect),
  releaseAudioInput: (token) => ipcRenderer.invoke(IpcChannel.AudioInputRelease, token),
  generate: (request) => ipcRenderer.invoke(IpcChannel.GenerationStart, request),
  createSession: () => ipcRenderer.invoke(IpcChannel.SessionCreate),
  getSession: (id) => ipcRenderer.invoke(IpcChannel.SessionGet, id),
  renameSession: (id, title) => ipcRenderer.invoke(IpcChannel.SessionRename, { id, title }),
  deleteSession: (id) => ipcRenderer.invoke(IpcChannel.SessionDelete, id),
  exportSession: (id) => ipcRenderer.invoke(IpcChannel.SessionExport, id),
  saveMedia: (sessionId, assetId) =>
    ipcRenderer.invoke(IpcChannel.MediaSave, { sessionId, assetId }),
  showMediaInFolder: (sessionId, assetId) =>
    ipcRenderer.invoke(IpcChannel.MediaShowInFolder, { sessionId, assetId }),
  copyText: (text) => ipcRenderer.invoke(IpcChannel.ClipboardWrite, text),
  setAlwaysOnTop: (enabled) => ipcRenderer.invoke(IpcChannel.WindowAlwaysOnTop, enabled),
  setWindowOpacity: (opacity) => ipcRenderer.invoke(IpcChannel.WindowSetOpacity, opacity),
  getWindowOpacity: () => ipcRenderer.invoke(IpcChannel.WindowGetOpacity),
  minimizeWindow: () => ipcRenderer.invoke(IpcChannel.WindowMinimize),
  toggleMaximizeWindow: () => ipcRenderer.invoke(IpcChannel.WindowToggleMaximize),
  closeWindow: () => ipcRenderer.invoke(IpcChannel.WindowClose),
  isWindowMaximized: () => ipcRenderer.invoke(IpcChannel.WindowIsMaximized),
  setSidebarState: (state) => ipcRenderer.invoke(IpcChannel.WindowSidebarStateSet, state),
  setTheme: (theme) => ipcRenderer.invoke(IpcChannel.ThemeSet, theme),
  openExternal: (url) => ipcRenderer.invoke(IpcChannel.ShellOpenExternal, url),
  openLogsDirectory: () => ipcRenderer.invoke(IpcChannel.LogsOpenDirectory),
  writeLog: (entry) => ipcRenderer.send(IpcChannel.LogWrite, entry),
  checkForUpdates: () => ipcRenderer.invoke(IpcChannel.UpdatesCheck),
  installUpdate: () => ipcRenderer.invoke(IpcChannel.UpdatesInstall),
  onSessionUpdated: (listener) =>
    subscribe<SessionUpdatedEvent>(IpcChannel.SessionUpdated, listener),
  onError: (listener) => subscribe<AppErrorEvent>(IpcChannel.AppError, listener),
  onUpdateState: (listener) => subscribe<UpdateStateEvent>(IpcChannel.UpdateState, listener),
  onWindowMaximizedChange: (listener) =>
    subscribe<boolean>(IpcChannel.WindowMaximizedChanged, listener),
  onSettingsOpenRequested: (listener) =>
    subscribe<void>(IpcChannel.SettingsOpenRequested, listener),
}

contextBridge.exposeInMainWorld('app', api)
