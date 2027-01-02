import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import App from './app/App'
import { loadMotionFeatures } from './app/providers/loadMotionFeatures'
import { queryClient } from './app/providers/queryClient'
import { preloadFirstPage, preloadOnFirstAction } from './app/router'
import { initOnboarding } from './features/onboarding'
import { initAnimations } from './shared/lib/animations'
import { loadFonts } from './shared/lib/fonts'
import { initI18n, warmUpNumberFormat } from './shared/lib/i18n'
import { initAppUpdate, initInstallPrompt } from './shared/lib/pwa'
import { initScrollbarWidth } from './shared/lib/scroll'
import { hideSplashWhen } from './shared/lib/splash'
import { loadTelegram } from './shared/lib/telegram'
import { initTheme } from './shared/lib/theme'
import { firstPageShown } from './shared/ui/PageWrapper'

import '@fontsource-variable/literata/wght.css'
import '@fontsource-variable/literata/wght-italic.css'
import '@fontsource-variable/noto-sans/wght.css'
import '@fontsource-variable/noto-sans/wght-italic.css'
import '@fontsource-variable/noto-serif/wght.css'
import '@fontsource-variable/noto-serif/wght-italic.css'
import './app/styles/index.scss'

initAnimations()
initScrollbarWidth()
if (import.meta.env.MODE !== 'android') {
  initInstallPrompt()
  initAppUpdate()
}

firstPageShown.then(preloadOnFirstAction)
firstPageShown.then(warmUpNumberFormat)
initOnboarding()

// Тема и язык могут браться из Telegram, поэтому определяем их после его SDK (на сайте он не качается)
const telegramReady = loadTelegram()
// Если предзагрузка сорвалась, роутер попробует загрузить модуль при рендере.
const pageReady = telegramReady.then(() => preloadFirstPage(queryClient)).catch(() => undefined)
const settingsReady = telegramReady.then(() => {
  initTheme()
  return initI18n()
})

// Рисуем первый экран сразу своими шрифтами: если они приходят позже, текст и кнопки скачут
const appReady = Promise.all([settingsReady, pageReady, loadFonts(settingsReady), loadMotionFeatures()])
appReady.then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})

hideSplashWhen(firstPageShown)
