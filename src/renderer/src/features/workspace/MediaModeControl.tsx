import type { MediaKind } from '@shared/types'
import { AudioLines, Film, Image, Volume2 } from 'lucide-react'
import { useTranslation } from '@renderer/hooks/useTranslation'
import styles from './MediaModeControl.module.css'

interface MediaModeControlProps {
  value: MediaKind
  onChange(value: MediaKind): void
}

export const MediaModeControl = ({ value, onChange }: MediaModeControlProps): React.JSX.Element => {
  const { t } = useTranslation()
  const options: Array<{ value: MediaKind; label: string; icon: React.JSX.Element }> = [
    { value: 'image', label: t('modes.image'), icon: <Image size={13} /> },
    { value: 'video', label: t('modes.video'), icon: <Film size={13} /> },
    { value: 'tts', label: t('modes.tts'), icon: <Volume2 size={13} /> },
    { value: 'stt', label: t('modes.stt'), icon: <AudioLines size={13} /> },
  ]

  return (
    <div className={styles.control} role="radiogroup" aria-label={t('settings.media')}>
      {options.map((option) => (
        <label
          className={`${styles.option} ${value === option.value ? styles.selected : ''}`}
          key={option.value}
        >
          <input
            type="radio"
            name="media-workflow"
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
          />
          {option.icon}
          <span>{option.label}</span>
        </label>
      ))}
    </div>
  )
}
