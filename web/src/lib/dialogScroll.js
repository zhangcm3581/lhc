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

export function positionDrawer(dialog) {
  if (!dialog) return
  const viewport = window.visualViewport
  const height = viewport?.height || window.innerHeight
  dialog.style.setProperty('--drawer-height', height + 'px')
  dialog.style.setProperty('--drawer-bottom', ((viewport?.offsetTop || 0) + height) + 'px')
}

export function outsideDrawer(event) {
  const rect = event.currentTarget.getBoundingClientRect()
  return event.clientY < rect.top || event.clientX < rect.left || event.clientX > rect.right
}
