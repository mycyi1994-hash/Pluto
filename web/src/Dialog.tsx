import { useLayoutEffect, useRef } from 'react'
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
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault()
        if (!locked) onClose()
      }}
    >
      <div className="row">
        <h2 id="dialog-title">{title}</h2>
        <button disabled={locked} className="icon" aria-label="Close" onClick={onClose}>
          <X size={19} />
        </button>
      </div>
      {children}
    </dialog>
  )
}
