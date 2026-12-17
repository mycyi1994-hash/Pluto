import { useLayoutEffect, useRef } from 'react'
import { motionOK } from './Motion'
import { X } from 'lucide-react'

export function Dialog({
  title,
  onClose,
  children,
  locked = false,
}: {
  title: string
  onClose: () => void
  children: React.ReactNode
  locked?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  const dismiss = () => {
    const dialog = ref.current
    if (!dialog || locked || dialog.dataset.leaving) return
    if (!motionOK()) return onClose()
    dialog.dataset.leaving = 'true'
    dialog.inert = true
    const exit = dialog.animate(
      [
        { opacity: 1, translate: '0 0' },
        { opacity: 0, translate: '0 6px' },
      ],
      { duration: 130, easing: 'ease-in', fill: 'forwards' },
    )
    exit.onfinish = () => {
      if (dialog.open) onClose()
    }
  }
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault()
        dismiss()
      }}
    >
      <div className="row">
        <h2 id="dialog-title">{title}</h2>
        <button disabled={locked} className="icon" aria-label="Close" onClick={dismiss}>
          <X size={19} />
        </button>
      </div>
      {children}
    </dialog>
  )
}
