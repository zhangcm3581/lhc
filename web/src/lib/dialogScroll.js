// 固定背景兼容 iOS；嵌套日历关闭后，外层弹窗仍保持锁定。
export function lockDialogBackground() {
  let savedPosition = null
  const root = document.documentElement
  function update() {
    const open = !!document.querySelector('dialog[open]')
    if (open && !savedPosition) {
      savedPosition = { x: window.scrollX, y: window.scrollY }
      root.style.setProperty('--dialog-scroll-top', `-${savedPosition.y}px`)
      root.classList.add('dialog-open')
    } else if (!open && savedPosition) {
      restore()
    }
  }
  function restore() {
    if (!savedPosition) return
    root.classList.remove('dialog-open')
    root.style.removeProperty('--dialog-scroll-top')
    window.scrollTo(savedPosition.x, savedPosition.y)
    savedPosition = null
  }
  const observer = new MutationObserver(update)
  observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] })
  update()
  return () => { observer.disconnect(); restore() }
}
