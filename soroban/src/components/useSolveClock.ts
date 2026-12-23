import { useCallback, useEffect, useRef } from 'react'

/** 部品が出てから何ミリ秒たったか。別のアプリを見ている・画面を消している間は数えない */
export function useSolveClock(): () => number {
  const sum = useRef(0)
  const from = useRef<number | null>(Date.now())
  useEffect(() => {
    const on = () => {
      if (document.hidden) {
        if (from.current !== null) sum.current += Date.now() - from.current
        from.current = null
      } else if (from.current === null) from.current = Date.now()
    }
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  return useCallback(() => sum.current + (from.current === null ? 0 : Date.now() - from.current), [])
}
