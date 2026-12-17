import { useRef, useState } from 'react'
import { type BackupState, decodeBackup, encodeBackup, makeBackup, summarize } from '../logic/backup'
import { useStore } from '../store'

function fmtDate(iso: string | null): string {
  if (!iso) return 'まだしていません'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
}

function summaryText(s: BackupState): string {
  const m = summarize(s)
  return `取り組んだレッスン ${m.lessons}・合格 ${m.passed}・★${m.stars}・練習した日 ${m.days}日`
}

/** 設定画面の「記録のバックアップ・引き継ぎ」 */
export function BackupSection() {
  const progress = useStore((s) => s.progress)
  const tech = useStore((s) => s.tech)
  const streakDays = useStore((s) => s.streakDays)
  const lastLesson = useStore((s) => s.lastLesson)
  const exams = useStore((s) => s.exams)
  const lastBackup = useStore((s) => s.lastBackup)
  const markBackup = useStore((s) => s.markBackup)
  const restoreBackup = useStore((s) => s.restoreBackup)

  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [manualCode, setManualCode] = useState<string | null>(null)
  const [restoreOpen, setRestoreOpen] = useState(false)
  const [paste, setPaste] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const current: BackupState = { progress, tech, streakDays, lastLesson, exams }
  const code = () => encodeBackup(makeBackup(current))

  const copyCode = async () => {
    const c = code()
    try {
      await navigator.clipboard.writeText(c)
      markBackup()
      setManualCode(null)
      setMsg({ ok: true, text: '引き継ぎコードをコピーしました。メモアプリなどに貼り付けて保存しておこう' })
    } catch {
      // コピーできないときは、選んでコピーしてもらう
      setManualCode(c)
      setMsg({ ok: true, text: '下のコードを長押しして「すべてを選択」→「コピー」してください' })
    }
  }

  const saveFile = async () => {
    const d = new Date()
    const name = `soroban-backup-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.txt`
    const file = new File([code()], name, { type: 'text/plain' })
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'そろばん道場の記録' })
      } else {
        const url = URL.createObjectURL(file)
        const a = document.createElement('a')
        a.href = url
        a.download = name
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 2000)
      }
      markBackup()
      setMsg({ ok: true, text: 'バックアップを保存しました（「ファイル」アプリなどに保存しておこう）' })
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return
      setMsg({ ok: false, text: 'ファイルに保存できませんでした。「引き継ぎコードをコピー」を使ってください' })
    }
  }

  const restoreFrom = (text: string) => {
    try {
      const b = decodeBackup(text)
      const when = b.savedAt ? `（${fmtDate(b.savedAt)} のバックアップ）` : ''
      if (
        !window.confirm(
          `この記録を戻します${when}\n${summaryText(b.state)}\n\n今の記録は消えません。合格や星は、良い方が残ります。`,
        )
      )
        return
      restoreBackup(b.state, b.savedAt || undefined)
      setPaste('')
      setRestoreOpen(false)
      setMsg({ ok: true, text: '記録を戻しました！' })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    }
  }

  const onFile = async (f: File | undefined) => {
    if (!f) return
    restoreFrom(await f.text())
    if (fileRef.current) fileRef.current.value = ''
  }

  return (
    <div className="backup">
      <div className="setting-label">記録のバックアップ・引き継ぎ</div>
      <div className="setting-desc">
        今の記録：{summaryText(current)}
        <br />
        最後のバックアップ：{fmtDate(lastBackup)}
      </div>
      <div className="backup-buttons">
        <button className="btn" onClick={copyCode}>
          📋 引き継ぎコードをコピー
        </button>
        <button className="btn" onClick={saveFile}>
          💾 ファイルに保存
        </button>
        <button className={`btn ${restoreOpen ? 'on' : ''}`} onClick={() => setRestoreOpen((o) => !o)}>
          📥 バックアップから戻す
        </button>
      </div>
      {manualCode && <textarea className="backup-code" readOnly value={manualCode} onFocus={(e) => e.target.select()} />}
      {restoreOpen && (
        <div className="backup-restore">
          <textarea
            className="backup-code"
            placeholder="ここに引き継ぎコード（SOROBAN1: で始まる文字）を貼り付け"
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
          />
          <div className="backup-buttons">
            <button className="btn primary" disabled={!paste.trim()} onClick={() => restoreFrom(paste)}>
              コードから戻す
            </button>
            <button className="btn" onClick={() => fileRef.current?.click()}>
              ファイルを選ぶ
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.json,text/plain,application/json"
            style={{ display: 'none' }}
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </div>
      )}
      {msg && <div className={`backup-msg ${msg.ok ? 'ok' : 'ng'}`}>{msg.text}</div>}
      <div className="setting-desc">
        記録はこのiPhoneの中の「開いたアプリごと」に保存されます。次のときは記録が別になる（消えたように見える）ので、ときどきバックアップしておくと安心です。
        <br />・ホーム画面のアイコンを削除して追加し直したとき（アップデートのために入れ直す必要はありません）
        <br />・ホーム画面のアイコンではなく、Safariやリンクから開いたとき
        <br />
        戻すときは今の記録と合わせるので、古いバックアップを戻しても記録が減ることはありません。
      </div>
    </div>
  )
}
