import { describe, expect, it } from 'vitest'
import { APP_LOCALES } from '../src/shared/constants'
import type { AppLocale } from '../src/shared/types'
import { resolveInitialLocale } from '../src/renderer/src/i18n/index'

import de from '../src/renderer/src/i18n/locales/de'
import en from '../src/renderer/src/i18n/locales/en'
import es from '../src/renderer/src/i18n/locales/es'
import fr from '../src/renderer/src/i18n/locales/fr'
import ja from '../src/renderer/src/i18n/locales/ja'
import ko from '../src/renderer/src/i18n/locales/ko'
import pt from '../src/renderer/src/i18n/locales/pt'
import ru from '../src/renderer/src/i18n/locales/ru'
import tr from '../src/renderer/src/i18n/locales/tr'
import zh from '../src/renderer/src/i18n/locales/zh'

function collectKeys(obj: unknown, prefix = ''): string[] {
  if (typeof obj !== 'object' || obj === null) return [prefix]
  const keys: string[] = []
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    const fullKey = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      keys.push(...collectKeys(value, fullKey))
    } else {
      keys.push(fullKey)
    }
  }
  return keys
}

const locales: Record<AppLocale, Record<string, unknown>> = {
  en: en as unknown as Record<string, unknown>,
  tr: tr as unknown as Record<string, unknown>,
  de: de as unknown as Record<string, unknown>,
  fr: fr as unknown as Record<string, unknown>,
  pt: pt as unknown as Record<string, unknown>,
  zh: zh as unknown as Record<string, unknown>,
  es: es as unknown as Record<string, unknown>,
  ru: ru as unknown as Record<string, unknown>,
  ja: ja as unknown as Record<string, unknown>,
  ko: ko as unknown as Record<string, unknown>,
}

describe('resolveInitialLocale', () => {
  it('returns en when navigator.language is not in the supported locales', () => {
    expect(resolveInitialLocale('jp-JP')).toBe('en')
  })

  it('returns tr when navigator.language starts with tr', () => {
    expect(resolveInitialLocale('tr-TR')).toBe('tr')
  })

  it('returns de when navigator.language starts with de', () => {
    expect(resolveInitialLocale('de-DE')).toBe('de')
  })

  it('returns fr when navigator.language starts with fr', () => {
    expect(resolveInitialLocale('fr-FR')).toBe('fr')
  })

  it('returns pt when navigator.language starts with pt', () => {
    expect(resolveInitialLocale('pt-BR')).toBe('pt')
  })

  it('returns zh when navigator.language starts with zh', () => {
    expect(resolveInitialLocale('zh-CN')).toBe('zh')
  })

  it('returns es when navigator.language starts with es', () => {
    expect(resolveInitialLocale('es-ES')).toBe('es')
  })

  it('returns ru when navigator.language starts with ru', () => {
    expect(resolveInitialLocale('ru-RU')).toBe('ru')
  })

  it('returns ja when navigator.language starts with ja', () => {
    expect(resolveInitialLocale('ja-JP')).toBe('ja')
  })

  it('returns ko when navigator.language starts with ko', () => {
    expect(resolveInitialLocale('ko-KR')).toBe('ko')
  })

  it('returns en when navigator.language is empty', () => {
    expect(resolveInitialLocale('')).toBe('en')
  })

  it('returns a valid AppLocale', () => {
    expect(APP_LOCALES).toContain(resolveInitialLocale('en-US'))
  })
})

describe('locale key consistency', () => {
  const englishKeys = collectKeys(locales.en).sort()

  it('all 10 locales are defined', () => {
    expect(Object.keys(locales)).toHaveLength(10)
    for (const locale of APP_LOCALES) {
      expect(locales[locale]).toBeDefined()
    }
  })

  it('all locales have the same leaf keys as English', () => {
    for (const [locale, resource] of Object.entries(locales)) {
      expect(collectKeys(resource).sort(), `Locale "${locale}" key mismatch`).toEqual(englishKeys)
    }
  })

  it('all locale values are non-empty strings', () => {
    for (const [locale, resource] of Object.entries(locales)) {
      const keys = collectKeys(resource)
      for (const key of keys) {
        const value: unknown = key
          .split('.')
          .reduce<Record<string, unknown> | undefined>(
            (obj, part) => obj?.[part] as Record<string, unknown> | undefined,
            resource as Record<string, unknown>,
          )
        expect(typeof value, `Locale "${locale}" key "${key}" should be a string`).toBe('string')
        expect(
          (value as string).length,
          `Locale "${locale}" key "${key}" should not be empty`,
        ).toBeGreaterThan(0)
      }
    }
  })
})
