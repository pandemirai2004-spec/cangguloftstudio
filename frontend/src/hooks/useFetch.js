import { useEffect, useState, useCallback } from 'react'
import { useI18n } from '../i18n'

/**
 * useFetch(() => api.properties(params), [deps])
 * -> { data, error, loading, reload }
 */
export function useFetch(fn, deps = []) {
  const { lang } = useI18n() // ganti bahasa = ambil ulang konten
  const [state, setState] = useState({ data: null, error: null, loading: true })
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const ctrl = new AbortController()
    setState((s) => ({ ...s, loading: true, error: null }))
    fn({ signal: ctrl.signal })
      .then((data) => setState({ data, error: null, loading: false }))
      .catch((error) => {
        if (error.name !== 'AbortError') setState({ data: null, error, loading: false })
      })
    return () => ctrl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick, lang])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { ...state, reload }
}
