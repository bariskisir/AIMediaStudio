import type { AIMediaStudioApi } from '@shared/ipc'

declare global {
  interface Window {
    app: AIMediaStudioApi
  }
}
