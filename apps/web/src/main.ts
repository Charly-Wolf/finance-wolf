import { createApp } from 'vue'
import App from './App.vue'
import { createI18nInstance } from './i18n'

createApp(App).use(createI18nInstance()).mount('#app')
