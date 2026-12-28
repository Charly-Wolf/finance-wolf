import { createApp } from 'vue'
import { registerSW } from 'virtual:pwa-register'
import App from './App.vue'
import { createI18nInstance } from './i18n'
import './styles.css'

registerSW({ immediate: true })

createApp(App).use(createI18nInstance()).mount('#app')
