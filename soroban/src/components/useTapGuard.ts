import { useCallback, useRef } from 'react'

/**
 * 画面が切り替わった直後のタップを少しの間だけ無視する。
 * 連打や、前の画面のボタンと同じ位置にあるボタンの押しまちがいを防ぐ。
 */
export function useTapGuard(ms = 450) {
  const until = useRef(Date.now() + ms)
  /** 今から d ミリ秒はタップを受け付けない */
  const arm = useCallback(
    (d = ms) => {
      until.current = Date.now() + d
    },
    [ms],
  )
  const guard = useCallback(
    <A extends unknown[]>(fn: (...a: A) => void) =>
      (...a: A) => {
        if (Date.now() < until.current) return
        fn(...a)
      },
    [],
  )
  return { guard, arm }
}
