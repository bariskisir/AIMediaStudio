import { SIDEBAR_WIDTH_LIMITS } from '@shared/constants'
import { DEFAULT_SETTINGS } from '@shared/defaults'
import type {
  ApiProviderKeySource,
  AppSettings,
  BootstrapPayload,
  DesktopPlatform,
  MediaKind,
  MediaModel,
  SessionDocument,
  SessionSummary,
  SessionUpdatedEvent,
  UpdateStateEvent,
} from '@shared/types'

export type AppPage = 'workspace' | 'settings'
export type SettingsSection = 'general' | 'media' | 'window' | 'system' | 'about'

export interface AppState {
  initialized: boolean
  page: AppPage
  settingsSection: SettingsSection
  settings: AppSettings
  platform: DesktopPlatform
  version: string
  hasApiKey: boolean
  apiKeySource: ApiProviderKeySource | null
  models: Record<MediaKind, MediaModel[]>
  sessions: SessionSummary[]
  currentSession: SessionDocument | null
  submitting: boolean
  update: UpdateStateEvent
  sessionsSidebarOpen: boolean
  sessionsSidebarWidth: number
  settingsSidebarCollapsed: boolean
}

const EMPTY_MODELS: Record<MediaKind, MediaModel[]> = {
  image: [],
  video: [],
  tts: [],
  stt: [],
}

export const createInitialAppState = (): AppState => ({
  initialized: false,
  page: 'workspace',
  settingsSection: 'general',
  settings: structuredClone(DEFAULT_SETTINGS),
  platform: 'win32',
  version: '0.0.0',
  hasApiKey: false,
  apiKeySource: null,
  models: { ...EMPTY_MODELS },
  sessions: [],
  currentSession: null,
  submitting: false,
  update: { state: 'idle' },
  sessionsSidebarOpen: false,
  sessionsSidebarWidth: SIDEBAR_WIDTH_LIMITS.default,
  settingsSidebarCollapsed: false,
})

const sortSessions = (sessions: SessionSummary[]): SessionSummary[] =>
  [...sessions].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))

export class AppStore {
  private state: AppState
  private readonly listeners = new Set<() => void>()

  public constructor(initialState: AppState = createInitialAppState()) {
    this.state = initialState
  }

  public getState = (): AppState => this.state

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  public hydrate(payload: BootstrapPayload): void {
    if (this.state.initialized) return
    this.update({
      ...this.state,
      initialized: true,
      settings: payload.settings,
      platform: payload.platform,
      version: payload.version,
      hasApiKey: payload.hasApiKey,
      apiKeySource: payload.apiKeySource,
      models: payload.models,
      sessions: payload.sessions,
      currentSession: payload.currentSession,
      sessionsSidebarOpen: payload.sidebar?.open ?? this.state.sessionsSidebarOpen,
      sessionsSidebarWidth:
        payload.sidebar?.width !== undefined
          ? Math.min(
              SIDEBAR_WIDTH_LIMITS.max,
              Math.max(SIDEBAR_WIDTH_LIMITS.min, Math.round(payload.sidebar.width)),
            )
          : this.state.sessionsSidebarWidth,
    })
  }

  public setPage(page: AppPage): void {
    if (this.state.page === page) return
    this.update({ ...this.state, page })
  }

  public setSettingsSection(section: SettingsSection): void {
    if (this.state.settingsSection === section) return
    this.update({ ...this.state, settingsSection: section })
  }

  public setSettings(settings: AppSettings): void {
    this.update({ ...this.state, settings })
  }

  public setApiKeyState(hasApiKey: boolean, apiKeySource: ApiProviderKeySource | null): void {
    this.update({ ...this.state, hasApiKey, apiKeySource })
  }

  public setModels(models: Record<MediaKind, MediaModel[]>): void {
    this.update({ ...this.state, models })
  }

  public replaceModels(kind: MediaKind, models: MediaModel[]): void {
    this.update({ ...this.state, models: { ...this.state.models, [kind]: models } })
  }

  public setSessions(sessions: SessionSummary[]): void {
    this.update({ ...this.state, sessions: sortSessions(sessions) })
  }

  public addSessionSummary(summary: SessionSummary): void {
    this.update({
      ...this.state,
      sessions: sortSessions([
        summary,
        ...this.state.sessions.filter((item) => item.id !== summary.id),
      ]),
    })
  }

  public replaceSessionSummary(summary: SessionSummary): void {
    const exists = this.state.sessions.some((item) => item.id === summary.id)
    this.update({
      ...this.state,
      sessions: sortSessions(
        exists
          ? this.state.sessions.map((item) => (item.id === summary.id ? summary : item))
          : [summary, ...this.state.sessions],
      ),
    })
  }

  public removeSessionSummary(sessionId: string): void {
    this.update({
      ...this.state,
      sessions: this.state.sessions.filter((item) => item.id !== sessionId),
    })
  }

  public setCurrentSession(session: SessionDocument | null): void {
    this.update({ ...this.state, currentSession: session })
  }

  public applySessionUpdated(event: SessionUpdatedEvent): void {
    this.replaceSessionSummary(event.summary)
    if (this.state.currentSession?.id === event.session.id) {
      this.update({ ...this.state, currentSession: event.session })
    }
  }

  public setSubmitting(submitting: boolean): void {
    if (this.state.submitting === submitting) return
    this.update({ ...this.state, submitting })
  }

  public setUpdateState(update: UpdateStateEvent): void {
    this.update({ ...this.state, update })
  }

  public setSessionsSidebarOpen(sessionsSidebarOpen: boolean): void {
    if (this.state.sessionsSidebarOpen === sessionsSidebarOpen) return
    this.update({ ...this.state, sessionsSidebarOpen })
  }

  public setSessionsSidebarWidth(width: number): void {
    const sessionsSidebarWidth = Math.min(
      SIDEBAR_WIDTH_LIMITS.max,
      Math.max(SIDEBAR_WIDTH_LIMITS.min, Math.round(width)),
    )
    if (this.state.sessionsSidebarWidth === sessionsSidebarWidth) return
    this.update({ ...this.state, sessionsSidebarWidth })
  }

  public setSettingsSidebarCollapsed(settingsSidebarCollapsed: boolean): void {
    if (this.state.settingsSidebarCollapsed === settingsSidebarCollapsed) return
    this.update({ ...this.state, settingsSidebarCollapsed })
  }

  private update(next: AppState): void {
    this.state = next
    for (const listener of this.listeners) listener()
  }
}

export const appStore = new AppStore()
