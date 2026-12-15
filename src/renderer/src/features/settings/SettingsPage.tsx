import type { AppSettingsPatch } from '@shared/types'
import {
  Info,
  Monitor,
  PanelLeftClose,
  PanelLeftOpen,
  Settings2,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { appStore, type SettingsSection } from '@renderer/state/AppStore'
import { useAppSelector } from '@renderer/state/useAppStore'
import { Tooltip } from '@renderer/ui/Feedback'
import styles from './SettingsPage.module.css'
import { AboutSection } from './sections/AboutSection'
import { GeneralSection } from './sections/GeneralSection'
import { MediaSection } from './sections/MediaSection'
import { SystemSection } from './sections/SystemSection'
import { WindowSection } from './sections/WindowSection'

interface SettingsPageProps {
  onSettingsChange: (patch: AppSettingsPatch) => Promise<void>
}

interface NavItem {
  key: SettingsSection
  label: string
  icon: React.JSX.Element
  dot?: boolean | undefined
}

export const SettingsPage = ({ onSettingsChange }: SettingsPageProps): React.JSX.Element => {
  const section = useAppSelector((state) => state.settingsSection)
  const sidebarCollapsed = useAppSelector((state) => state.settingsSidebarCollapsed)
  const update = useAppSelector((state) => state.update)
  const version = useAppSelector((state) => state.version)
  const { t } = useTranslation()

  const hasUpdateBadge = update.state === 'available' || update.state === 'downloaded'

  const primaryItems: NavItem[] = [
    { key: 'general', label: t('settings.general'), icon: <Settings2 size={16} /> },
    { key: 'media', label: t('settings.media'), icon: <Sparkles size={16} /> },
    { key: 'window', label: t('settings.windowTray'), icon: <Monitor size={16} /> },
  ]

  const secondaryItems: NavItem[] = [
    {
      key: 'system',
      label: t('settings.system'),
      icon: <SlidersHorizontal size={16} />,
      dot: hasUpdateBadge,
    },
    { key: 'about', label: t('settings.about'), icon: <Info size={16} /> },
  ]

  const renderSection = (): React.JSX.Element => {
    switch (section) {
      case 'media':
        return <MediaSection onSettingsChange={onSettingsChange} />
      case 'window':
        return <WindowSection onSettingsChange={onSettingsChange} />
      case 'system':
        return <SystemSection onSettingsChange={onSettingsChange} />
      case 'about':
        return <AboutSection />
      default:
        return <GeneralSection onSettingsChange={onSettingsChange} />
    }
  }

  const renderNavItem = (item: NavItem): React.JSX.Element => {
    const active = section === item.key
    const button = (
      <button
        type="button"
        key={item.key}
        aria-current={active ? 'page' : undefined}
        aria-label={item.label}
        className={`${styles.navItem} ${active ? styles.navItemActive : ''} ${sidebarCollapsed ? styles.navItemCollapsed : ''}`}
        onClick={() => appStore.setSettingsSection(item.key)}
      >
        <span className={styles.navIcon}>{item.icon}</span>
        {!sidebarCollapsed && <span className={styles.navLabel}>{item.label}</span>}
        {item.dot && (
          <span
            className={`${styles.navDot} ${sidebarCollapsed ? styles.navDotCompact : ''}`}
            aria-hidden="true"
          />
        )}
      </button>
    )

    if (sidebarCollapsed) {
      return (
        <Tooltip key={item.key} placement="right" title={item.label}>
          {button}
        </Tooltip>
      )
    }
    return button
  }

  return (
    <main className={styles.shell}>
      <aside
        className={`${styles.sidebar} ${sidebarCollapsed ? styles.sidebarCollapsed : ''}`}
        aria-label={t('settings.title')}
      >
        <nav className={styles.navGroups}>
          <div className={styles.navGroup}>{primaryItems.map(renderNavItem)}</div>
          <hr className={styles.navDivider} />
          <div className={styles.navGroup}>{secondaryItems.map(renderNavItem)}</div>
        </nav>
        <div
          className={`${styles.sidebarFooterRow} ${sidebarCollapsed ? styles.sidebarFooterCollapsed : ''}`}
        >
          {!sidebarCollapsed && (
            <button
              type="button"
              className={styles.sidebarFooter}
              onClick={() => appStore.setSettingsSection('about')}
            >
              <span>{t('app.name')}</span>
              <span className={styles.sidebarVersion}>v{version}</span>
            </button>
          )}
          <Tooltip
            placement={sidebarCollapsed ? 'right' : 'top'}
            title={t(sidebarCollapsed ? 'sidebar.showSidebar' : 'sidebar.hideSidebar')}
          >
            <button
              type="button"
              className={styles.sidebarCollapseButton}
              aria-label={t(sidebarCollapsed ? 'sidebar.showSidebar' : 'sidebar.hideSidebar')}
              aria-expanded={!sidebarCollapsed}
              onClick={() => appStore.setSettingsSidebarCollapsed(!sidebarCollapsed)}
            >
              {sidebarCollapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
            </button>
          </Tooltip>
        </div>
      </aside>
      <div className={styles.viewport}>
        <div className={styles.content}>{renderSection()}</div>
      </div>
    </main>
  )
}
