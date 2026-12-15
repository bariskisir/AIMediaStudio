import { readFile, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { OPENROUTER_API_KEY_ENV_VAR } from '@shared/appInfo'
import { MEDIA_KINDS } from '@shared/openrouter'
import type { ApiProviderKeySource } from '@shared/types'
import { safeStorage } from 'electron'

interface CredentialVault {
  openRouterApiKey: string
}

const ENV_MANAGED_ERROR = 'This API key is managed by the environment variable.'

const normalizeVault = (value: unknown): CredentialVault => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { openRouterApiKey: '' }
  const candidate = (value as Record<string, unknown>).openRouterApiKey
  return { openRouterApiKey: typeof candidate === 'string' ? candidate : '' }
}

export class CredentialStore {
  public constructor(
    private readonly filePath: string,
    private readonly env: NodeJS.ProcessEnv = process.env,
  ) {}

  public getEnvironmentApiKey(): string | null {
    return this.env[OPENROUTER_API_KEY_ENV_VAR]?.trim() || null
  }

  public async getApiKey(): Promise<string | null> {
    const environmentKey = this.getEnvironmentApiKey()
    if (environmentKey) return environmentKey
    return (await this.readVault()).openRouterApiKey || null
  }

  public async getApiKeySource(): Promise<ApiProviderKeySource | null> {
    if (this.getEnvironmentApiKey()) return 'environment'
    return (await this.readVault()).openRouterApiKey ? 'stored' : null
  }

  public async hasApiKey(): Promise<boolean> {
    return Boolean(await this.getApiKey())
  }

  public async saveApiKey(apiKey: string): Promise<void> {
    if (this.getEnvironmentApiKey()) throw new Error(ENV_MANAGED_ERROR)
    await this.writeVault({ openRouterApiKey: apiKey })
  }

  public async deleteApiKey(): Promise<ApiProviderKeySource | null> {
    if (this.getEnvironmentApiKey()) throw new Error(ENV_MANAGED_ERROR)
    await this.removeFile(this.filePath)
    return null
  }

  private legacyFilePath(kind: string): string {
    return join(dirname(this.filePath), `credentials-${kind}-openrouter.bin`)
  }

  private async readVault(): Promise<CredentialVault> {
    const fromJson = await this.readJsonVault()
    if (fromJson) return fromJson
    return (await this.tryMigrateLegacyVault()) ?? { openRouterApiKey: '' }
  }

  private async readJsonVault(): Promise<CredentialVault | null> {
    try {
      const parsed: unknown = JSON.parse(await readFile(this.filePath, 'utf8'))
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
      return normalizeVault(parsed)
    } catch {
      return null
    }
  }

  private async tryMigrateLegacyVault(): Promise<CredentialVault | null> {
    try {
      if (!(await safeStorage.isAsyncEncryptionAvailable())) return null
      let apiKey = ''
      for (const kind of MEDIA_KINDS) {
        const encrypted = await readFile(this.legacyFilePath(kind)).catch(() => null)
        if (!encrypted) continue
        const decrypted = await safeStorage.decryptStringAsync(encrypted).catch(() => null)
        if (decrypted?.result) {
          apiKey = decrypted.result
          break
        }
      }
      if (!apiKey) return null
      await this.writeVault({ openRouterApiKey: apiKey })
      for (const kind of MEDIA_KINDS) await this.removeFile(this.legacyFilePath(kind))
      return { openRouterApiKey: apiKey }
    } catch {
      return null
    }
  }

  private async writeVault(vault: CredentialVault): Promise<void> {
    await writeFile(this.filePath, JSON.stringify(vault, null, 2), { mode: 0o600 })
  }

  private async removeFile(target: string): Promise<void> {
    try {
      await unlink(target)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }
}
