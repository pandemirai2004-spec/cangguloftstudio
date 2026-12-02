import { useEffect, useState } from 'react'

/** true selama media query cocok, mis. useMedia('(max-width: 767px)') */
export function useMedia(q) {
  const [ok, setOk] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches)
  useEffect(() => {
    const m = window.matchMedia(q)
    const on = () => setOk(m.matches)
    on()
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [q])
  return ok
}

/** HP saja (< 768px). Tablet & desktop tidak terpengaruh. */
export const MOBILE_Q = '(max-width: 767px)'
export const useMobile = () => useMedia(MOBILE_Q)
