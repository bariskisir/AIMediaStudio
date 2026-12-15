import type { SessionDocument } from '@shared/types'

export const renderSessionMetadata = (session: SessionDocument): string =>
  `${JSON.stringify(session, null, 2)}\n`
