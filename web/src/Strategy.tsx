import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Bookmark, Link2, Trash2, X } from 'lucide-react'
import { fmt } from './math'
import { labels } from './sdk'
import {
  decodeStrategy,
  encodeStrategy,
  readStrategies,
  strategyLimit,
  strategyLink,
  type StrategyData,
} from './strategyData'
import './strategy.css'

const storageKey = 'funnel.strategies.v1'

function Preview({ data }: { data: StrategyData }) {
  const { network, amount, weights, range, input } = data
  const maximum = Math.max(1, ...weights)
  return (
    <span className="strategy-preview">
      <span
        className="strategy-bars"
        role="img"
        aria-label={'Relative weights: ' + weights.join(', ')}
        style={weights.length === 16 ? { gap: '2%' } : undefined}
      >
        {weights.map((weight, i) => (
          <span key={i} style={{ height: (100 * weight) / maximum + '%', opacity: weight ? 1 : 0.25 }} />
        ))}
      </span>
      <span>
        {amount ? fmt(amount) : '—'} {labels[input]}
        <small>
          {network} · {range ? '±' + range / 100 + '%' : 'Full'} ·{' '}
          {weights.length === 1 ? 'Single range' : weights.length + ' blocks'}
        </small>
      </span>
    </span>
  )
}

export function Strategy({ data, onApply }: { data: StrategyData; onApply: (s: StrategyData) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const manualLink = useRef<HTMLInputElement>(null)
  const [visible, setVisible] = useState(false)
  const [items, setItems] = useState<string[]>([])
  const [message, show] = useState('')
  const [manual, setManual] = useState('')
  useEffect(() => {
    if (visible) dialog.current?.showModal()
  }, [visible])
  useEffect(() => {
    if (manual) {
      manualLink.current?.focus()
      manualLink.current?.select()
    }
  }, [manual])
  const hash = encodeStrategy(data)
  const saved = !!hash && items.includes(hash)
  function open() {
    show('')
    setManual('')
    try {
      setItems(readStrategies(localStorage.getItem(storageKey)))
    } catch {
      setItems([])
      show('Browser storage is unavailable. You can still copy the link.')
    }
    setVisible(true)
  }
  function change(key: string, remove: boolean) {
    try {
      const current = readStrategies(localStorage.getItem(storageKey))
      const rest = current.filter((item) => item !== key)
      if (!remove && rest.length >= strategyLimit) {
        setItems(current)
        show('Delete a saved strategy to make room.')
        return
      }
      const next = remove ? rest : [key, ...rest]
      localStorage.setItem(storageKey, JSON.stringify(next))
      setItems(next)
      show(remove ? 'Strategy deleted.' : 'Saved in this browser.')
    } catch {
      show('Could not update browser storage. Check your privacy settings.')
    }
  }
  async function copy() {
    const link = strategyLink(window.location.href, data)
    if (!link) return show('Open Studio over HTTP or HTTPS to share a link.')
    try {
      await navigator.clipboard.writeText(link)
      setManual('')
      show('Strategy link copied.')
    } catch {
      setManual(link)
      show('Select and copy the link below.')
    }
  }
  return (
    <>
      <button
        type="button"
        className="strategy-open"
        title="Save or share strategy"
        aria-haspopup="dialog"
        onClick={open}
      >
        <Bookmark size={15} aria-hidden />
        Strategy
      </button>
      {visible &&
        createPortal(
          <dialog
            ref={dialog}
            onClose={() => setVisible(false)}
            className="strategy-modal"
            aria-labelledby="strategy-title"
            onClick={(e) => {
              if (e.target !== e.currentTarget) return
              const rect = e.currentTarget.getBoundingClientRect()
              if (
                e.clientX < rect.left ||
                e.clientX > rect.right ||
                e.clientY < rect.top ||
                e.clientY > rect.bottom
              )
                e.currentTarget.close()
            }}
          >
            <div className="row">
              <h2 id="strategy-title">Strategy</h2>
              <button
                type="button"
                className="icon"
                aria-label="Close strategy"
                onClick={() => dialog.current?.close()}
              >
                <X size={17} />
              </button>
            </div>
            <div className="strategy-current">
              <Preview data={data} />
              {data.weights.length === 16 && (
                <small>All 16 weights stay editable. Quotes use up to 9 ranges.</small>
              )}
            </div>
            <p>
              {hash
                ? 'Links include your amount, token, network, range and weights. Saved and shared strategies open in read-only mode without sharing your wallet address.'
                : !data.amount
                  ? 'Enter a positive amount with up to six decimal places to save or share.'
                  : 'Draw at least one block to save or share this strategy.'}
            </p>
            <div className="strategy-actions">
              <button
                type="button"
                disabled={!hash || saved}
                onClick={() => hash && change(hash, false)}
              >
                <Bookmark size={16} />
                {saved ? 'Saved' : 'Save'}
              </button>
              <button type="button" disabled={!hash} onClick={copy}>
                <Link2 size={16} />
                Copy link
              </button>
            </div>
            <small role="status">{message}</small>
            {manual && (
              <input
                aria-label="Strategy link"
                readOnly
                value={manual}
                onFocus={(e) => e.currentTarget.select()}
                onClick={(e) => e.currentTarget.select()}
                ref={manualLink}
              />
            )}
            <div className="row strategy-caption">
              <b>Saved in this browser</b>
              <small>
                {items.length} / {strategyLimit}
              </small>
            </div>
            {items.length === 0 && <small>Save a strategy to reuse its allocation here.</small>}
            {items.map((item, i) => {
              const strategy = decodeStrategy(item)!
              return (
                <div key={item} className="row strategy-entry">
                  <button
                    type="button"
                    onClick={() => {
                      dialog.current?.close()
                      onApply(strategy)
                    }}
                  >
                    <Preview data={strategy} />
                    <span>Load</span>
                  </button>
                  <button
                    type="button"
                    className="icon"
                    aria-label={'Delete saved strategy ' + (i + 1)}
                    onClick={() => change(item, true)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              )
            })}
          </dialog>,
          document.body,
        )}
    </>
  )
}
