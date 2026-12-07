import { useCallback, useEffect, useRef } from 'react'

export const UNSAVED_CHANGES_MESSAGE = 'Bạn có thay đổi chưa lưu. Đóng và bỏ các thay đổi này?'

// Stack of open modals so Escape only closes the top-most one (e.g. an entry
// modal opened inside the session modal).
const openModalStack = []

/**
 * Close a modal with Escape, asking for confirmation when it has unsaved changes.
 *
 * Returns `requestClose`: use it for ✕ / Hủy buttons too, so every way of
 * closing without saving shows the same warning.
 *
 * Popovers inside a modal (date picker, dropdowns) that handle Escape
 * themselves should call `e.preventDefault()` so the modal stays open.
 */
export function useModalClose({ isOpen = true, onClose, isDirty = false, message = UNSAVED_CHANGES_MESSAGE }) {
  const latest = useRef({ onClose, isDirty, message })
  latest.current = { onClose, isDirty, message }

  const requestClose = useCallback(() => {
    const { onClose: close, isDirty: dirty, message: msg } = latest.current
    if (dirty && !window.confirm(msg)) return false
    if (close) close()
    return true
  }, [])

  useEffect(() => {
    if (!isOpen) return undefined
    const token = {}
    openModalStack.push(token)

    const onKeyDown = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return
      if (openModalStack[openModalStack.length - 1] !== token) return
      e.preventDefault()
      requestClose()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      const index = openModalStack.indexOf(token)
      if (index !== -1) openModalStack.splice(index, 1)
    }
  }, [isOpen, requestClose])

  return requestClose
}

/** Compare two plain values (form snapshots) by content. */
export function isSameData(a, b) {
  return JSON.stringify(a) === JSON.stringify(b)
}
