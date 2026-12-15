import type { SessionSummary } from '@shared/types'
import {
  AudioLines,
  FileJson,
  Film,
  Image as ImageIcon,
  Pencil,
  Plus,
  Trash2,
  Volume2,
} from 'lucide-react'
import { useState } from 'react'
import { useSessionCommands } from '@renderer/hooks/useSessionCommands'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { useAppSelector } from '@renderer/state/useAppStore'
import { Button } from '@renderer/ui/Button'
import { FloatingMenu, type MenuItem } from '@renderer/ui/DropdownMenu'
import { Tag, Tooltip } from '@renderer/ui/Feedback'
import { TextField } from '@renderer/ui/Fields'
import { ConfirmModal, Modal } from '@renderer/ui/Modal'
import { formatDate } from '@renderer/utils/formatters'
import { getGenerationStatusTone } from '@renderer/utils/generationStatus'
import styles from './SessionsSidebar.module.css'

export const SessionsSidebar = (): React.JSX.Element => {
  const sessions = useAppSelector((state) => state.sessions)
  const currentSession = useAppSelector((state) => state.currentSession)
  const sidebarOpen = useAppSelector((state) => state.sessionsSidebarOpen)
  const timeFormat = useAppSelector((state) => state.settings.timeFormat)
  const actions = useSessionCommands()
  const { t } = useTranslation()
  const [renameTarget, setRenameTarget] = useState<SessionSummary | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [renaming, setRenaming] = useState(false)
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false)
  const [deletingAll, setDeletingAll] = useState(false)
  const [menu, setMenu] = useState<{
    anchor: { x: number; y: number }
    items: MenuItem[]
  } | null>(null)

  const displayTitle = (item: SessionSummary): string =>
    item.isDefaultTitle ? t('sessions.newSession') : item.title

  const beginRename = (item: SessionSummary): void => {
    setRenameTarget(item)
    setRenameValue(displayTitle(item))
  }

  const commitRename = async (): Promise<void> => {
    if (!renameTarget || !renameValue.trim()) return
    setRenaming(true)
    const renamed = await actions.renameSession(renameTarget.id, renameValue.trim())
    setRenaming(false)
    if (renamed) setRenameTarget(null)
  }

  const canDelete = (item: SessionSummary): boolean => {
    if (sessions.length === 1 && !item.hasItem) return false
    return !['submitting', 'pending', 'in_progress'].includes(item.status ?? '')
  }

  const canDeleteAll = sessions.some(canDelete)

  const handleDeleteAll = async (): Promise<void> => {
    if (deletingAll) return
    setDeletingAll(true)
    try {
      for (const session of sessions) {
        if (canDelete(session)) await actions.deleteSession(session.id)
      }
      setConfirmDeleteAll(false)
    } finally {
      setDeletingAll(false)
    }
  }

  const mediaIcon = (item: SessionSummary): React.JSX.Element => {
    if (item.mediaKind === 'video') return <Film size={14} />
    if (item.mediaKind === 'tts') return <Volume2 size={14} />
    if (item.mediaKind === 'stt') return <AudioLines size={14} />
    return <ImageIcon size={14} />
  }

  const openSessionMenu = (event: React.MouseEvent, item: SessionSummary): void => {
    event.preventDefault()
    setMenu({
      anchor: { x: event.clientX, y: event.clientY },
      items: [
        {
          key: 'rename',
          icon: <Pencil size={14} />,
          label: t('common.rename'),
          onSelect: () => beginRename(item),
        },
        {
          key: 'export',
          icon: <FileJson size={14} />,
          label: t('sessions.exportJson'),
          disabled: !item.hasItem,
          onSelect: () => void actions.exportSession(item.id),
        },
        {
          key: 'delete',
          icon: <Trash2 size={14} />,
          label: t('common.delete'),
          danger: true,
          dividerBefore: true,
          disabled: !canDelete(item),
          onSelect: () => void actions.deleteSession(item.id),
        },
      ],
    })
  }

  return (
    <>
      <aside
        className={`${styles.container} ${sidebarOpen ? '' : styles.collapsed}`}
        aria-hidden={!sidebarOpen}
      >
        {sidebarOpen && (
          <>
            <header className={styles.header}>
              <span>{t('nav.sessions')}</span>
              <div className={styles.headerActions}>
                <Tooltip title={t('sessions.deleteAll')}>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={!canDeleteAll || deletingAll}
                    aria-label={t('sessions.deleteAll')}
                    icon={<Trash2 size={15} />}
                    onClick={() => setConfirmDeleteAll(true)}
                  />
                </Tooltip>
                <Tooltip title={t('sessions.newSession')}>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={t('sessions.newSession')}
                    icon={<Plus size={15} />}
                    onClick={() => void actions.createSession()}
                  />
                </Tooltip>
              </div>
            </header>
            <div className={styles.scrollArea}>
              {sessions.length === 0 ? (
                <div className={styles.emptyWrap}>{t('sessions.emptyTitle')}</div>
              ) : (
                <div className={styles.list}>
                  {sessions.map((item) => (
                    <div
                      key={item.id}
                      className={`${styles.item} ${currentSession?.id === item.id ? styles.active : ''}`}
                      onContextMenu={(event) => openSessionMenu(event, item)}
                    >
                      <button
                        type="button"
                        className={styles.openButton}
                        onClick={() => void actions.openSession(item.id)}
                      >
                        <span className={styles.fileIcon}>{mediaIcon(item)}</span>
                        <span className={styles.itemBody}>
                          <span className={styles.itemTitle}>{displayTitle(item)}</span>
                          <span className={styles.itemMeta}>
                            {formatDate(item.updatedAt, timeFormat)}
                          </span>
                          {item.status && (
                            <Tag tone={getGenerationStatusTone(item.status)}>
                              {item.status.replace('_', ' ')}
                            </Tag>
                          )}
                        </span>
                      </button>
                      <Tooltip title={t('common.delete')}>
                        <Button
                          className={styles.deleteButton}
                          variant="ghost"
                          size="sm"
                          disabled={!canDelete(item)}
                          aria-label={t('common.delete')}
                          icon={<Trash2 size={13} />}
                          onClick={() => void actions.deleteSession(item.id)}
                        />
                      </Tooltip>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </aside>

      <FloatingMenu
        open={menu !== null}
        anchor={menu?.anchor ?? null}
        items={menu?.items ?? []}
        onClose={() => setMenu(null)}
      />

      <Modal
        open={renameTarget !== null}
        title={t('sessions.renameSession')}
        onClose={() => setRenameTarget(null)}
        footer={
          <>
            <Button onClick={() => setRenameTarget(null)} disabled={renaming}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="primary"
              loading={renaming}
              disabled={!renameValue.trim()}
              onClick={() => void commitRename()}
            >
              {t('common.rename')}
            </Button>
          </>
        }
      >
        <TextField
          value={renameValue}
          maxLength={200}
          ariaLabel={t('sessions.renameSession')}
          onChange={setRenameValue}
          onKeyDown={(event) => {
            if (event.key === 'Enter') void commitRename()
          }}
        />
      </Modal>

      <ConfirmModal
        open={confirmDeleteAll}
        title={t('sessions.deleteAll')}
        description={t('sessions.deleteAll')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        danger
        loading={deletingAll}
        onConfirm={() => void handleDeleteAll()}
        onCancel={() => setConfirmDeleteAll(false)}
      />
    </>
  )
}
