import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { AppSettings, AppSettingsPatch } from '@shared/types'
import { parsePersistedSettings, settingsSchema } from './SettingsSchema'

export class SettingsStore {
  private readonly settingsPath: string
  private readonly fileOperationTails = new Map<string, Promise<void>>()

  public constructor(private readonly rootPath: string) {
    this.settingsPath = join(rootPath, 'settings.json')
  }

  public async initialize(): Promise<void> {
    await mkdir(this.rootPath, { recursive: true })
    await this.removeObsoleteTemporaryFiles(this.rootPath)
  }

  public async loadSettings(): Promise<AppSettings> {
    return this.withFileLock(this.settingsPath, () => this.readSettingsUnlocked())
  }

  public async saveSettings(settings: AppSettings): Promise<AppSettings> {
    const validated = settingsSchema.parse(settings)
    await this.withFileLock(this.settingsPath, () =>
      this.writeJsonUnlocked(this.settingsPath, validated),
    )
    return validated
  }

  public async updateSettings(patch: AppSettingsPatch): Promise<AppSettings> {
    return this.withFileLock(this.settingsPath, async () => {
      const current = await this.readSettingsUnlocked()
      const imagePatch = patch.image?.providers?.openrouter
      const videoPatch = patch.video?.providers?.openrouter
      const ttsPatch = patch.tts?.providers?.openrouter
      const sttPatch = patch.stt?.providers?.openrouter
      const validated = settingsSchema.parse({
        ...current,
        ...patch,
        image: {
          provider: patch.image?.provider ?? current.image.provider,
          providers: {
            openrouter: { ...current.image.providers.openrouter, ...imagePatch },
          },
        },
        video: {
          provider: patch.video?.provider ?? current.video.provider,
          providers: {
            openrouter: { ...current.video.providers.openrouter, ...videoPatch },
          },
        },
        tts: {
          provider: patch.tts?.provider ?? current.tts.provider,
          providers: {
            openrouter: { ...current.tts.providers.openrouter, ...ttsPatch },
          },
        },
        stt: {
          provider: patch.stt?.provider ?? current.stt.provider,
          providers: {
            openrouter: { ...current.stt.providers.openrouter, ...sttPatch },
          },
        },
      })
      await this.writeJsonUnlocked(this.settingsPath, validated)
      return validated
    })
  }

  private async readSettingsUnlocked(): Promise<AppSettings> {
    try {
      const value: unknown = JSON.parse(await readFile(this.settingsPath, 'utf8'))
      return parsePersistedSettings(value)
    } catch {
      return parsePersistedSettings(null)
    }
  }

  private async writeJsonUnlocked(filePath: string, value: unknown): Promise<void> {
    await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  }

  private async withFileLock<T>(filePath: string, operation: () => Promise<T>): Promise<T> {
    const previous = this.fileOperationTails.get(filePath) ?? Promise.resolve()
    let release = (): void => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const tail = previous.catch(() => undefined).then(() => gate)
    this.fileOperationTails.set(filePath, tail)
    await previous.catch(() => undefined)
    try {
      return await operation()
    } finally {
      release()
      if (this.fileOperationTails.get(filePath) === tail) this.fileOperationTails.delete(filePath)
    }
  }

  private async removeObsoleteTemporaryFiles(directoryPath: string): Promise<void> {
    const entries = await readdir(directoryPath, { withFileTypes: true })
    await Promise.allSettled(
      entries
        .filter((entry) => entry.isFile() && entry.name.endsWith('.tmp'))
        .map((entry) => unlink(join(directoryPath, entry.name))),
    )
  }
}
