import { useEffect, useState } from 'react'

export function useRoute(): string[] {
  const get = () => (location.hash.replace(/^#\/?/, '') || 'home').split('/').filter(Boolean)
  const [r, setR] = useState(get)
  useEffect(() => {
    const on = () => { setR(get()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return r
}
export const go = (path: string) => { location.hash = '#/' + path.replace(/^\//, '') }
export const back = (fallback = 'home') => { if (history.length > 1) history.back(); else go(fallback) }
