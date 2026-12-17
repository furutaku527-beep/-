import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import App from './App'
import './index.css'

// 新しいバージョンは、アプリを開いたとき（画面に戻ったとき）に自動で確認して入れる。
// アイコンを入れ直さなくても更新されるので、記録が消えない。
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return
    const check = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) reg.update().catch(() => {})
    }
    document.addEventListener('visibilitychange', check)
    setInterval(check, 60 * 60 * 1000)
  },
})

// 記録（localStorage）を、iPhoneが空き容量のために自動で消さないようにお願いする
navigator.storage?.persist?.().catch(() => {})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
