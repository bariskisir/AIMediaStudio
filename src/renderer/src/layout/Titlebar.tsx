import type { AppSettingsPatch } from '@shared/types'
import { PanelLeftClose, PanelRightClose } from 'lucide-react'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { appStore } from '@renderer/state/AppStore'
import { useAppSelector } from '@renderer/state/useAppStore'
import { Button } from '@renderer/ui/Button'
import { Tooltip } from '@renderer/ui/Feedback'
import logoUrl from '../../../../build/icon.svg'
import styles from './Layout.module.css'
import { NavigationActions } from './NavigationActions'
import { WindowControls } from './WindowControls'

interface TitlebarProps {
  onSettingsChange: (patch: AppSettingsPatch) => Promise<void>
}

export const Titlebar = ({ onSettingsChange }: TitlebarProps): React.JSX.Element => {
  const page = useAppSelector((state) => state.page)
  const sidebarOpen = useAppSelector((state) => state.sessionsSidebarOpen)
  const platform = useAppSelector((state) => state.platform)
  const { t } = useTranslation()

  return (
    <header
      className={`${styles.titlebar} ${platform === 'darwin' ? styles.nativeControls : ''} drag-region`}
    >
      <div className={`${styles.topActions} no-drag`}>
        <Tooltip placement="bottom" title={t('app.name')}>
          <Button
            variant="ghost"
            className={styles.titleButton}
            aria-label={t('app.name')}
            icon={<img className={styles.titleLogo} src={logoUrl} alt="" />}
            onClick={() => appStore.setPage('workspace')}
          />
        </Tooltip>

        {page === 'workspace' && (
          <Tooltip
            placement="bottom"
            title={t(sidebarOpen ? 'sidebar.hideSidebar' : 'sidebar.showSidebar')}
          >
            <Button
              variant="ghost"
              className={styles.titleButton}
              aria-label={t(sidebarOpen ? 'sidebar.hideSidebar' : 'sidebar.showSidebar')}
              icon={sidebarOpen ? <PanelLeftClose size={18} /> : <PanelRightClose size={18} />}
              onClick={() => appStore.setSessionsSidebarOpen(!sidebarOpen)}
            />
          </Tooltip>
        )}
      </div>

      <div className={styles.rightActions}>
        <NavigationActions onSettingsChange={onSettingsChange} />
        <WindowControls />
      </div>
    </header>
  )
}
