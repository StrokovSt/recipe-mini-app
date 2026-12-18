import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import App from './app/App'
import { loadMotionFeatures } from './app/providers/loadMotionFeatures'
import { queryClient } from './app/providers/queryClient'
import { preloadCurrentPage, preloadOnFirstAction } from './app/router'
import { meQuery } from './entities/user'
import { initOnboarding } from './features/onboarding'
import { initAnimations } from './shared/lib/animations'
import { loadFonts } from './shared/lib/fonts'
import { initI18n, warmUpNumberFormat } from './shared/lib/i18n'
import { initInstallPrompt } from './shared/lib/pwa'
import { hideSplashWhen } from './shared/lib/splash'
import { loadTelegram } from './shared/lib/telegram'
import { initTheme } from './shared/lib/theme'
import { firstPageShown } from './shared/ui/PageWrapper'
import { preloadLoader } from './shared/ui/Spinner'

import '@fontsource-variable/literata/wght.css'
import '@fontsource-variable/literata/wght-italic.css'
import '@fontsource-variable/noto-sans/wght.css'
import '@fontsource-variable/noto-sans/wght-italic.css'
import '@fontsource-variable/noto-serif/wght.css'
import '@fontsource-variable/noto-serif/wght-italic.css'
import './app/styles/index.scss'

// Код открытой страницы качается параллельно со шрифтами и словарями, к рендеру он уже готов
preloadCurrentPage()
initAnimations()
initInstallPrompt()

firstPageShown.then(preloadOnFirstAction)
firstPageShown.then(warmUpNumberFormat)
// Котики для последующих загрузок не должны задерживать первый экран.
firstPageShown.then(() => {
  preloadLoader()
  preloadLoader('catMagnifier')
})
initOnboarding()

// Тема и язык могут браться из Telegram, поэтому определяем их после его SDK (на сайте он не качается)
const settingsReady = loadTelegram().then(() => {
  // Запросу нужен initData, а словари и движок анимаций могут загружаться параллельно с ним.
  void queryClient.prefetchQuery(meQuery)
  initTheme()
  return initI18n()
})

const appReady = Promise.all([settingsReady, loadMotionFeatures()])
appReady.then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})

// Шрифты качаются после старта, чтобы не отнимать сеть у кода и словарей. Заставка ждёт и их:
// под ней текст сменит шрифт незаметно
hideSplashWhen(Promise.all([firstPageShown, appReady.then(loadFonts)]))
