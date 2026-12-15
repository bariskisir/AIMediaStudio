import { randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, rm, unlink, writeFile } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { GENERATION_STATUSES } from '@shared/constants'
import { MEDIA_KINDS } from '@shared/openrouter'
import type {
  DeleteSessionResult,
  GenerationItem,
  SessionDocument,
  SessionSummary,
} from '@shared/types'
import { z } from 'zod'

const mediaAssetSchema = z.object({
  id: z.uuid(),
  fileName: z.string().min(1).max(240),
  mediaType: z.string().min(1).max(100),
  size: z.number().int().nonnegative(),
  url: z.string().min(1).max(500),
})

const persistedAudioInputSchema = z.object({
  originalName: z.string().min(1).max(240),
  fileName: z.string().min(1).max(240),
  mediaType: z.string().min(1).max(100),
  format: z.enum(['wav', 'mp3', 'flac', 'm4a', 'ogg', 'webm', 'aac']),
  size: z.number().int().positive(),
})

const generationItemSchema = z.object({
  id: z.uuid(),
  kind: z.enum(MEDIA_KINDS),
  provider: z.literal('openrouter'),
  modelId: z.string().min(1).max(200),
  prompt: z.string().max(20_000),
  status: z.enum(GENERATION_STATUSES),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  options: z.record(z.string(), z.unknown()),
  assets: z.array(mediaAssetSchema).max(10),
  inputAudio: persistedAudioInputSchema.optional(),
  resultText: z.string().max(1_000_000).optional(),
  costUsd: z.number().nonnegative().optional(),
  error: z.string().max(4_000).optional(),
  remoteJobId: z.string().max(500).optional(),
  pollingUrl: z.url().optional(),
})

const sessionSchema = z.object({
  id: z.uuid(),
  title: z.string().min(1).max(200),
  isDefaultTitle: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  item: generationItemSchema.nullable(),
})

const DEFAULT_SESSION_TITLE = 'New Generation'

const assertSessionId = (id: string): void => {
  if (!z.uuid().safeParse(id).success) throw new Error('Invalid session identifier.')
}

export const toSessionSummary = (document: SessionDocument): SessionSummary => ({
  id: document.id,
  title: document.title,
  isDefaultTitle: document.isDefaultTitle,
  createdAt: document.createdAt,
  updatedAt: document.updatedAt,
  hasItem: document.item !== null,
  ...(document.item ? { mediaKind: document.item.kind, status: document.item.status } : {}),
  preview:
    (document.item?.kind === 'stt'
      ? document.item.resultText || document.item.inputAudio?.originalName
      : document.item?.prompt
    )?.slice(0, 140) ?? '',
})

export class SessionStore {
  private readonly sessionsPath: string
  private readonly mediaPath: string
  private readonly operationTails = new Map<string, Promise<void>>()

  public constructor(private readonly rootPath: string) {
    this.sessionsPath = join(rootPath, 'sessions')
    this.mediaPath = join(rootPath, 'media')
  }

  public async initialize(): Promise<void> {
    await Promise.all([
      mkdir(this.rootPath, { recursive: true }),
      mkdir(this.sessionsPath, { recursive: true }),
      mkdir(this.mediaPath, { recursive: true }),
    ])
  }

  public getMediaRoot(): string {
    return this.mediaPath
  }

  public async createSession(title?: string): Promise<SessionDocument> {
    const now = new Date().toISOString()
    const normalizedTitle = title?.trim().slice(0, 200)
    const document: SessionDocument = {
      id: randomUUID(),
      title: normalizedTitle || DEFAULT_SESSION_TITLE,
      isDefaultTitle: !normalizedTitle,
      createdAt: now,
      updatedAt: now,
      item: null,
    }
    await this.writeSession(document)
    return document
  }

  public async getSession(id: string): Promise<SessionDocument> {
    assertSessionId(id)
    const filePath = this.sessionPath(id)
    return this.withLock(filePath, () => this.readSessionUnlocked(filePath))
  }

  public async listSessions(): Promise<SessionSummary[]> {
    const entries = await readdir(this.sessionsPath, { withFileTypes: true })
    const documents = await Promise.all(
      entries
        .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
        .map(async (entry): Promise<SessionDocument | null> => {
          try {
            return await this.readSessionUnlocked(join(this.sessionsPath, entry.name))
          } catch {
            return null
          }
        }),
    )
    return documents
      .filter((document): document is SessionDocument => document !== null)
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
      .map(toSessionSummary)
  }

  public async setGeneration(id: string, item: GenerationItem): Promise<SessionDocument> {
    return this.updateSession(id, (document) => {
      if (document.item) throw new Error('This session already contains a generation.')
      document.item = generationItemSchema.parse(item) as GenerationItem
      const titleSource = item.kind === 'stt' ? item.inputAudio?.originalName : item.prompt.trim()
      document.title = titleSource?.slice(0, 64) || DEFAULT_SESSION_TITLE
      document.isDefaultTitle = false
      document.updatedAt = item.updatedAt
    })
  }

  public async updateGeneration(id: string, item: GenerationItem): Promise<SessionDocument> {
    return this.updateSession(id, (document) => {
      if (!document.item || document.item.id !== item.id) {
        throw new Error('Generation does not belong to this session.')
      }
      document.item = generationItemSchema.parse(item) as GenerationItem
      document.updatedAt = item.updatedAt
    })
  }

  public async renameSession(id: string, title: string): Promise<SessionDocument> {
    const normalized = title.trim().slice(0, 200)
    if (!normalized) throw new Error('Session title cannot be empty.')
    return this.updateSession(id, (document) => {
      document.title = normalized
      document.isDefaultTitle = false
      document.updatedAt = new Date().toISOString()
    })
  }

  public async deleteSession(id: string): Promise<DeleteSessionResult> {
    assertSessionId(id)
    return this.withLock(this.sessionsPath, async () => {
      const sessions = await this.listSessions()
      const target = sessions.find((candidate) => candidate.id === id)
      if (!target) return { deleted: false }
      if (
        target.status === 'submitting' ||
        target.status === 'pending' ||
        target.status === 'in_progress'
      ) {
        throw new Error('An active generation cannot be deleted.')
      }
      if (sessions.length === 1 && !target.hasItem) return { deleted: false }
      const replacement = sessions.length === 1 ? await this.createSession() : undefined
      await unlink(this.sessionPath(id)).catch((error: unknown) => {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      })
      const assetDirectory = this.sessionMediaPath(id)
      await rm(assetDirectory, { recursive: true, force: true })
      return replacement ? { deleted: true, replacement } : { deleted: true }
    })
  }

  public resolveAssetPath(sessionId: string, fileName: string): string {
    assertSessionId(sessionId)
    if (!fileName || fileName !== fileName.split(/[\\/]/).at(-1)) {
      throw new Error('Invalid media file name.')
    }
    const root = resolve(this.sessionMediaPath(sessionId), 'outputs')
    const candidate = resolve(root, fileName)
    if (candidate !== root && !candidate.startsWith(`${root}${sep}`)) {
      throw new Error('Media path escaped its session directory.')
    }
    return candidate
  }

  public resolveInputPath(sessionId: string, fileName: string): string {
    assertSessionId(sessionId)
    if (!fileName || fileName !== fileName.split(/[\\/]/).at(-1)) {
      throw new Error('Invalid input file name.')
    }
    const root = resolve(this.sessionMediaPath(sessionId), 'inputs')
    const candidate = resolve(root, fileName)
    if (candidate !== root && !candidate.startsWith(`${root}${sep}`)) {
      throw new Error('Input path escaped its session directory.')
    }
    return candidate
  }

  public getSessionInputPath(sessionId: string): string {
    assertSessionId(sessionId)
    return join(this.sessionMediaPath(sessionId), 'inputs')
  }

  public getSessionOutputPath(sessionId: string): string {
    assertSessionId(sessionId)
    return join(this.sessionMediaPath(sessionId), 'outputs')
  }

  public createAssetUrl(sessionId: string, assetId: string): string {
    assertSessionId(sessionId)
    if (!z.uuid().safeParse(assetId).success) throw new Error('Invalid asset identifier.')
    return `aimedia://asset/${sessionId}/${assetId}`
  }

  private async updateSession(
    id: string,
    mutate: (document: SessionDocument) => void,
  ): Promise<SessionDocument> {
    assertSessionId(id)
    const filePath = this.sessionPath(id)
    return this.withLock(filePath, async () => {
      const document = await this.readSessionUnlocked(filePath)
      mutate(document)
      const validated = sessionSchema.parse(document) as SessionDocument
      await this.writeJsonUnlocked(filePath, validated)
      return validated
    })
  }

  private async writeSession(document: SessionDocument): Promise<void> {
    const validated = sessionSchema.parse(document) as SessionDocument
    await this.withLock(this.sessionPath(validated.id), () =>
      this.writeJsonUnlocked(this.sessionPath(validated.id), validated),
    )
  }

  private async readSessionUnlocked(filePath: string): Promise<SessionDocument> {
    return sessionSchema.parse(JSON.parse(await readFile(filePath, 'utf8'))) as SessionDocument
  }

  private sessionPath(id: string): string {
    return join(this.sessionsPath, `${id}.json`)
  }

  private sessionMediaPath(id: string): string {
    assertSessionId(id)
    return join(this.mediaPath, id)
  }

  private async writeJsonUnlocked(filePath: string, value: unknown): Promise<void> {
    await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  }

  private async withLock<T>(key: string, operation: () => Promise<T>): Promise<T> {
    const previous = this.operationTails.get(key) ?? Promise.resolve()
    let release = (): void => undefined
    const gate = new Promise<void>((resolveGate) => {
      release = resolveGate
    })
    const tail = previous.catch(() => undefined).then(() => gate)
    this.operationTails.set(key, tail)
    await previous.catch(() => undefined)
    try {
      return await operation()
    } finally {
      release()
      if (this.operationTails.get(key) === tail) this.operationTails.delete(key)
    }
  }
}
