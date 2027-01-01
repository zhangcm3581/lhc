import { createApp } from 'vue'
import App from './App.vue'
import './style.css'

createApp(App).mount('#app')

// 避免移动浏览器刷新时恢复表单焦点和键盘缩放。
window.addEventListener('pagehide', () => {
  const field = document.activeElement
  if (field?.matches('input, textarea, select')) field.blur()
})
