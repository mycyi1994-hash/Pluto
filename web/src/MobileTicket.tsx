import { type RefObject } from 'react'
import { ChevronDown } from 'lucide-react'
import './mobile-ticket.css'

// A jump to the actual controls, never a second transaction action.
export function MobileTicket({
  target,
  count,
  amount,
}: {
  target: RefObject<HTMLElement | null>
  count: number
  amount: string
}) {
  return (
    <button
      type="button"
      className="ticket-jump"
      onClick={() => {
        const el = target.current
        el?.focus({ preventScroll: true })
        el?.scrollIntoView({
          block: 'start',
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        })
      }}
    >
      <span>
        {amount} · {count} {count === 1 ? 'NFT' : 'NFTs'}
      </span>
      <b>
        View quote <ChevronDown size={16} aria-hidden />
      </b>
    </button>
  )
}
