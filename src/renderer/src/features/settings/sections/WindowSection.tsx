import { WINDOW_OPACITY_LIMITS } from '@shared/constants'
import type { AppSettingsPatch, TrayIconPreset } from '@shared/types'
import { useEffect, useState } from 'react'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { useAppSelector } from '@renderer/state/useAppStore'
import { AlertBanner, SettingLabel } from '@renderer/ui/Feedback'
import { SegmentedControl } from '@renderer/ui/SegmentedControl'
import { Slider } from '@renderer/ui/Slider'
import { Switch } from '@renderer/ui/Switch'
import styles from '../SettingsPage.module.css'

interface WindowSectionProps {
  onSettingsChange: (patch: AppSettingsPatch) => Promise<void>
}

export const WindowSection = ({ onSettingsChange }: WindowSectionProps): React.JSX.Element => {
  const settings = useAppSelector((state) => state.settings)
  const platform = useAppSelector((state) => state.platform)
  const { t } = useTranslation()
  const [opacity, setOpacity] = useState(settings.windowOpacity)
  const trayUnavailable = platform === 'linux'

  useEffect(() => {
    setOpacity(settings.windowOpacity)
  }, [settings.windowOpacity])

  const previewOpacity = (next: number): void => {
    setOpacity(next)
    void window.app.setWindowOpacity(next).catch(() => undefined)
  }

  const commitOpacity = (next: number): void => {
    const quantized = Math.round(next / WINDOW_OPACITY_LIMITS.step) * WINDOW_OPACITY_LIMITS.step
    void onSettingsChange({ windowOpacity: Number(quantized.toFixed(2)) })
  }

  return (
    <>
      <header className={styles.pageHeader}>
        <div className={styles.pageTitleGroup}>
          <h1>{t('settings.windowTray')}</h1>
          <p>{t('settings.contentProtectionDescription')}</p>
        </div>
      </header>

      <section className={styles.groupSection}>
        <div className={styles.groupHeader}>
          <h2 className={styles.groupTitle}>{t('settings.windowSection')}</h2>
        </div>
        <div className={styles.card}>
          <div className={styles.row}>
            <SettingLabel
              title={t('settings.alwaysOnTop')}
              description={t('settings.alwaysOnTopDescription')}
            />
            <Switch
              checked={settings.alwaysOnTop}
              ariaLabel={t('settings.alwaysOnTop')}
              onChange={(alwaysOnTop) => void onSettingsChange({ alwaysOnTop })}
            />
          </div>

          <div className={styles.row}>
            <SettingLabel
              title={t('settings.contentProtection')}
              description={t('settings.contentProtectionDescription')}
            />
            <Switch
              checked={settings.contentProtection}
              ariaLabel={t('settings.contentProtection')}
              onChange={(contentProtection) => void onSettingsChange({ contentProtection })}
            />
          </div>

          <div className={styles.row}>
            <SettingLabel
              title={t('settings.windowOpacity')}
              description={t('settings.windowOpacityDescription')}
            />
            <div className={styles.control}>
              <Slider
                className={styles.sliderControl}
                value={opacity}
                min={WINDOW_OPACITY_LIMITS.min}
                max={WINDOW_OPACITY_LIMITS.max}
                step={WINDOW_OPACITY_LIMITS.step}
                ariaLabel={t('settings.windowOpacity')}
                formatValue={(value) => `${Math.round(value * 100)}%`}
                onChange={previewOpacity}
                onCommit={commitOpacity}
              />
            </div>
          </div>
        </div>
      </section>

      <section className={styles.groupSection}>
        <div className={styles.groupHeader}>
          <h2 className={styles.groupTitle}>{t('settings.traySection')}</h2>
          {trayUnavailable && (
            <span className={styles.groupHint}>{t('settings.trayUnavailable')}</span>
          )}
        </div>
        <div className={styles.card}>
          {trayUnavailable && (
            <div className={styles.bannerRow}>
              <AlertBanner tone="info">{t('settings.trayUnavailable')}</AlertBanner>
            </div>
          )}

          <div className={`${styles.row} ${trayUnavailable ? styles.rowDisabled : ''}`}>
            <SettingLabel
              title={t('settings.showTaskbar')}
              description={t('settings.showTaskbarDescription')}
            />
            <Switch
              checked={settings.showTaskbar}
              disabled={trayUnavailable}
              ariaLabel={t('settings.showTaskbar')}
              onChange={(showTaskbar) => void onSettingsChange({ showTaskbar })}
            />
          </div>

          <div className={`${styles.row} ${trayUnavailable ? styles.rowDisabled : ''}`}>
            <SettingLabel
              title={t('settings.showTrayIcon')}
              description={t('settings.showTrayIconDescription')}
            />
            <Switch
              checked={settings.showTrayIcon}
              disabled={trayUnavailable}
              ariaLabel={t('settings.showTrayIcon')}
              onChange={(showTrayIcon) =>
                void onSettingsChange({
                  showTrayIcon,
                  ...(!showTrayIcon ? { minimizeToTrayOnClose: false, startMinimized: false } : {}),
                })
              }
            />
          </div>

          <div
            className={`${styles.row} ${trayUnavailable || !settings.showTrayIcon ? styles.rowDisabled : ''}`}
          >
            <SettingLabel
              title={t('settings.trayIcon')}
              description={t('settings.trayIconDescription')}
            />
            <div className={styles.control}>
              <SegmentedControl<TrayIconPreset>
                value={settings.trayIcon}
                disabled={trayUnavailable || !settings.showTrayIcon}
                options={[
                  { value: 'default', label: t('settings.trayIconDefault') },
                  { value: 'bluetooth', label: t('settings.trayIconBluetooth') },
                  { value: 'weather', label: t('settings.trayIconWeather') },
                ]}
                onChange={(trayIcon) => void onSettingsChange({ trayIcon })}
              />
            </div>
          </div>

          <div
            className={`${styles.row} ${trayUnavailable || !settings.showTrayIcon ? styles.rowDisabled : ''}`}
          >
            <SettingLabel
              title={t('settings.minimizeToTrayOnClose')}
              description={t('settings.minimizeToTrayOnCloseDescription')}
            />
            <Switch
              checked={settings.minimizeToTrayOnClose}
              disabled={trayUnavailable || !settings.showTrayIcon}
              ariaLabel={t('settings.minimizeToTrayOnClose')}
              onChange={(minimizeToTrayOnClose) => void onSettingsChange({ minimizeToTrayOnClose })}
            />
          </div>

          <div
            className={`${styles.row} ${trayUnavailable || !settings.showTrayIcon ? styles.rowDisabled : ''}`}
          >
            <SettingLabel
              title={t('settings.startMinimized')}
              description={t('settings.startMinimizedDescription')}
            />
            <Switch
              checked={settings.startMinimized}
              disabled={trayUnavailable || !settings.showTrayIcon}
              ariaLabel={t('settings.startMinimized')}
              onChange={(startMinimized) => void onSettingsChange({ startMinimized })}
            />
          </div>
        </div>
      </section>
    </>
  )
}
