import type { GenerationStatus } from '@shared/types'

export type GenerationStatusTone = 'success' | 'primary' | 'error' | 'warning' | 'default'

export const isActiveGenerationStatus = (status: GenerationStatus | undefined): boolean =>
  status === 'submitting' || status === 'pending' || status === 'in_progress'

export const getGenerationStatusTone = (status: GenerationStatus): GenerationStatusTone => {
  if (status === 'completed') return 'success'
  if (status === 'failed') return 'error'
  if (status === 'cancelled' || status === 'expired') return 'warning'
  if (isActiveGenerationStatus(status)) return 'primary'
  return 'default'
}
