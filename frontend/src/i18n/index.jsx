import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import id from './id'
import en from './en'
import { getCurrency, setCurrencyState } from '../lib/currency'

/**
 * Dua bahasa (id/en) tanpa library.
 * - t('kunci', { var }) -> teks sesuai bahasa; {var} diganti nilainya
 * - Pilihan bahasa disimpan di browser tamu; pengunjung pertama mengikuti bahasa browser
 * - getLang() dipakai kode di luar React (api.js, format.js)
 */
const DICTS = { id, en }
const KEY = 'cls_lang'
const CUR_KEY = 'cls_currency'
let current = 'id'

export const getLang = () => current

function initialLang() {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'id' || saved === 'en') return saved
  } catch { /* storage diblokir: abaikan */ }
  const nav = (typeof navigator !== 'undefined' && navigator.language) || 'id'
  return nav.toLowerCase().startsWith('id') ? 'id' : 'en'
}

export function translate(lang, key, vars) {
  let s = DICTS[lang]?.[key] ?? DICTS.id[key] ?? key
  // bentuk tunggal|jamak: '{n} night|{n} nights' (dipilih dari vars.n)
  if (s.includes('|') && vars && vars.n != null) s = s.split('|')[Number(vars.n) === 1 ? 0 : 1]
  if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? `{${k}}`))
  return s
}

const I18nContext = createContext({ lang: 'id', setLang: () => {}, t: (k) => k })

function initialCurrency(lang) {
  try {
    const saved = localStorage.getItem(CUR_KEY)
    if (saved) return saved
  } catch { /* abaikan */ }
  return lang === 'id' ? 'IDR' : 'USD'
}

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(() => (current = initialLang()))
  // mata uang tampilan ikut di sini supaya semua komponen yang memakai useI18n ikut diperbarui
  const [currency, setCurState] = useState(() => { setCurrencyState(initialCurrency(current)); return getCurrency() })
  const [ratesTick, setRatesTick] = useState(0)
  const setCurrency = useCallback((c) => {
    setCurrencyState(c)
    setCurState(getCurrency())
    try { localStorage.setItem(CUR_KEY, getCurrency()) } catch { /* abaikan */ }
  }, [])
  const ratesLoaded = useCallback(() => setRatesTick((n) => n + 1), [])

  const setLang = useCallback((l) => {
    current = l
    setLangState(l)
    try { localStorage.setItem(KEY, l) } catch { /* abaikan */ }
  }, [])

  useEffect(() => {
    document.documentElement.lang = lang
    document.title = translate(lang, 'meta.title')
  }, [lang])

  const t = useCallback((key, vars) => translate(lang, key, vars), [lang])
  const value = useMemo(() => ({ lang, setLang, t, currency, setCurrency, ratesLoaded, ratesTick }), [lang, setLang, t, currency, setCurrency, ratesLoaded, ratesTick])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export const useI18n = () => useContext(I18nContext)
