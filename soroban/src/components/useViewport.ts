import { useEffect, useState } from 'react'

export interface Viewport {
  w: number
  h: number
  /** スマホを横向きにしているとき（高さが低い横長の画面） */
  landscape: boolean
}

function read(): Viewport {
  const w = window.innerWidth
  const h = window.innerHeight
  return { w, h, landscape: w > h && h <= 560 }
}

/** 画面の大きさと向き（回転にあわせて更新） */
export function useViewport(): Viewport {
  const [vp, setVp] = useState<Viewport>(() => (typeof window === 'undefined' ? { w: 390, h: 800, landscape: false } : read()))
  useEffect(() => {
    const on = () => setVp(read())
    window.addEventListener('resize', on)
    window.addEventListener('orientationchange', on)
    return () => {
      window.removeEventListener('resize', on)
      window.removeEventListener('orientationchange', on)
    }
  }, [])
  return vp
}
