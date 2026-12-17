import { type RefObject } from 'react'
import { ChevronDown } from 'lucide-react'
import { motionOK } from './Motion'
import './mobile-ticket.css'

// A jump to the actual controls, never a second transaction action.
export function MobileTicket({
  target,
  count,
  amount,
  single = false,
}: {
  target: RefObject<HTMLElement | null>
  count: number
  amount: string
  single?: boolean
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
          behavior: motionOK() ? 'smooth' : 'instant',
        })
      }}
    >
      <span className="ticket-summary">
        <span className="ticket-plan">
          <strong>{single ? '1 LP position' : '1 LP strategy'}</strong>
          <span className="ticket-amount">{amount}</span>
        </span>
        <span className="ticket-scope">
          {count} price range{count === 1 ? '' : 's'} · 1 transaction
        </span>
      </span>
      <b>
        View quote <ChevronDown size={16} aria-hidden />
      </b>
    </button>
  )
}
