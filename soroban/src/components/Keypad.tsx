import { playKey, unlockAudio } from '../sfx'

interface Props {
  value: string
  onChange: (v: string) => void
  onSubmit: () => void
  disabled?: boolean
  /** 何も入力していないときの案内 */
  placeholder?: string
}

const KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', 'del', '0', 'ok']

export function Keypad({ value, onChange, onSubmit, disabled, placeholder = '答えを入力' }: Props) {
  const press = (k: string) => {
    if (disabled) return
    unlockAudio()
    if (k !== 'ok') playKey()
    if (k === 'del') onChange(value.slice(0, -1))
    else if (k === 'ok') {
      if (value !== '') onSubmit()
    } else if (value.length < 9) onChange(value === '0' ? k : value + k)
  }
  return (
    <div className="keypad">
      <div className="keypad-display">{value === '' ? <span className="ph">{placeholder}</span> : Number(value).toLocaleString('ja-JP')}</div>
      <div className="keypad-grid">
        {KEYS.map((k) => (
          <button
            key={k}
            className={`key ${k === 'ok' ? 'key-ok' : ''} ${k === 'del' ? 'key-del' : ''}`}
            onClick={() => press(k)}
            disabled={disabled || (k === 'ok' && value === '')}
          >
            {k === 'del' ? '⌫' : k === 'ok' ? 'OK' : k}
          </button>
        ))}
      </div>
    </div>
  )
}
