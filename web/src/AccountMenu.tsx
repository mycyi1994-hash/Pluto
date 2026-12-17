import { useState } from 'react'
import {
  Wallet,
  ChevronDown,
  Copy,
  Check,
  RefreshCw,
  ShieldCheck,
  Layers3,
  Repeat2,
  CirclePlay,
  Eye,
  EyeOff,
} from 'lucide-react'
import { Dialog } from './Dialog'
import { demoBuild } from './build'
import { Coin, short } from './Assets'
import { fmt } from './math'
import {
  readError,
  onyxWallet,
  identity,
  validAddress,
  deployer,
  type Account,
  type Network,
} from './sdk'
import './account.css'

function Avatar({ owner }: { owner: string }) {
  // Symmetric address marker for visual recognition. Always pair it with the address.
  const hue = Array.from(owner).reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 360, 0)
  return (
    <svg className="account-avatar" viewBox="0 0 32 32" aria-hidden>
      <circle cx="16" cy="16" r="16" fill={`hsl(${hue} 60% 78%)`} />
      {Array.from({ length: 25 }, (_, i) => {
        const x = i % 5,
          y = Math.floor(i / 5)
        return owner.charCodeAt(y * 3 + Math.min(x, 4 - x) + 2) % 2 || i === 12 ? (
          <rect key={i} x={6 + 4 * x} y={6 + 4 * y} width="4.1" height="4.1" fill="#121918" />
        ) : null
      })}
    </svg>
  )
}
export function AccountTrigger({
  owner,
  connected,
  example,
  onClick,
  onDemo,
}: {
  owner: string
  connected: boolean
  example: boolean
  onClick: () => void
  onDemo: () => void
}) {
  if (!demoBuild && example)
    return (
      <>
        <button className="wallet demo-account" onClick={onClick} aria-haspopup="dialog">
          <Eye size={17} aria-hidden />
          <span>
            Demo
            <small>Read only</small>
          </span>
          <ChevronDown className="menu-chevron" size={16} aria-hidden />
        </button>
        <button className="demo-toggle" onClick={onDemo}>
          Exit demo
        </button>
      </>
    )
  if (!demoBuild && !owner)
    return (
      <>
        <button className="demo-toggle" onClick={onDemo} title="Explore three sample strategies without a wallet">
          <CirclePlay size={16} aria-hidden />
          Try Demo
        </button>
        <button className="wallet connect-wallet" onClick={onClick} aria-haspopup="dialog">
          <Wallet size={16} aria-hidden />
          Connect Wallet
        </button>
      </>
    )
  return (
    <button className="wallet" onClick={onClick} aria-haspopup="dialog">
      {owner ? (
        <>
          <Avatar owner={owner} />
          <span>
            <small>{connected ? 'Connected' : 'Read only'}</small>
            {short(owner)}
          </span>
          <ChevronDown className="menu-chevron" size={16} />
        </>
      ) : (
        <>
          <Wallet size={16} />
          View address
        </>
      )}
    </button>
  )
}
type Props = {
  network: Network
  owner: string
  connected: boolean
  example: boolean
  account?: Account
  error?: string
  refresh: () => void
  positions: () => void
  close: () => void
  choose: (a: string, isWallet: boolean) => void
}
export function WalletDialog({
  network,
  owner,
  connected,
  example,
  account,
  error,
  refresh,
  positions,
  close,
  choose,
}: Props) {
  const [switching, switchTo] = useState(!owner)
  const [copyStatus, copied] = useState('')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(owner)
      copied('Address copied')
    } catch {
      copied('Select the address to copy it manually.')
    }
  }
  const [err, set] = useState(''),
    [address, enter] = useState(''),
    [busy, wait] = useState(false)
  const connect = async () => {
    if (demoBuild || (onyxWallet && network === 'Mainnet')) return
    wait(true)
    set('')
    try {
      const a = window.adena
      if (!a)
        throw Error('Adena was not detected. Install the extension or view a public address below.')
      const r = await a.AddEstablish('Funnel')
      if (
        r.status !== 'success' &&
        r.type !== 'ALREADY_CONNECTED' &&
        !r.message?.toLowerCase().includes('already')
      )
        throw Error(r.message || 'Connection declined.')
      choose(await identity(a, network), true)
    } catch (e) {
      set(readError(e))
    } finally {
      wait(false)
    }
  }
  const valid = validAddress(address)
  const title = owner ? 'Switch address' : demoBuild ? 'View address' : 'Connect Wallet'
  const identityLabel = example
    ? demoBuild
      ? 'Demo account'
      : 'Team demo'
    : connected
      ? 'Adena account'
      : 'Watching address'
  return (
    <Dialog title={switching ? title : 'Account'} onClose={close} locked={busy}>
      {switching ? (
        <form
          className="address-form"
          onSubmit={(e) => {
            e.preventDefault()
            if (valid && !busy) choose(address, false)
          }}
        >
          {!demoBuild && !(onyxWallet && network === 'Mainnet') && (
            <div className="wallet-connection">
              <p>Connect on {network}. You approve each transaction in Adena.</p>
              <button type="button" className="primary" disabled={busy} onClick={connect}>
                <Wallet size={18} />
                {busy ? 'Waiting for Adena…' : 'Connect Adena'}
              </button>
              {err && (
                <p role="alert" className="warning">
                  {err}
                </p>
              )}
            </div>
          )}
          <label htmlFor="public-address">
            <Eye size={16} aria-hidden />
            Public address · {network}
          </label>
          <input
            className="text"
            id="public-address"
            aria-label="Public address"
            placeholder="g1…"
            value={address}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="none"
            autoFocus={demoBuild}
            disabled={busy}
            aria-invalid={!!address && !valid}
            aria-describedby="address-help"
            onChange={(e) => enter(e.target.value.trim())}
          />
          <p id="address-help" aria-live="polite" className={address && !valid ? 'bad' : ''}>
            {address && !valid
              ? 'Enter a valid 40-character Gno address.'
              : 'Read-only access. No signatures or transfers.'}
          </p>
          <button type="submit" disabled={busy || !valid} className={demoBuild ? 'primary' : 'outline'}>
            View positions
          </button>
          {demoBuild && !example && (
            <button
              type="button"
              disabled={busy}
              className="outline"
              onClick={() => choose(deployer, false)}
            >
              View demo account
            </button>
          )}
          {owner && (
            <button
              type="button"
              className="account-back"
              disabled={busy}
              onClick={() => {
                switchTo(false)
                set('')
                enter('')
              }}
            >
              Back to account
            </button>
          )}
        </form>
      ) : (
        <div className="account-menu">
          <div className="account-identity">
            <Avatar owner={owner} />
            <div>
              <strong>{identityLabel}</strong>
              <span>
                {network} · {connected ? 'Connected' : 'Read only'}
              </span>
            </div>
            <button className="icon" title="Copy address" aria-label="Copy address" onClick={copy}>
              {copyStatus === 'Address copied' ? <Check size={17} /> : <Copy size={17} />}
            </button>
          </div>
          <div className="address-string">{owner}</div>
          <div className="copy-status" role="status">
            {copyStatus}
          </div>
          {example && !demoBuild && (
            <p className="demo-explanation">
              These balances come from the team’s public {network} account. You have read-only access.
              {network === 'Mainnet' && ' The Positions tab shows a separate sample portfolio.'}
            </p>
          )}
          <div className="row account-caption">
            <h3>Balances</h3>
            <button className="icon" aria-label="Refresh balances" onClick={refresh}>
              <RefreshCw size={15} />
            </button>
          </div>
          {account ? (
            <dl className="balance-list">
              {['GNOT', 'wugnot', 'GNS'].map((label, i) => (
                <div key={label}>
                  <dt>
                    {i === 0 ? (
                      <span className="native-symbol" aria-hidden>
                        G
                      </span>
                    ) : (
                      <Coin i={i - 1} />
                    )}
                    {label}
                  </dt>
                  <dd>{fmt(i === 0 ? account.native : account.balance[i - 1])}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p role="status">{error ? 'Balance unavailable. Try refreshing.' : 'Reading balances…'}</p>
          )}
          {!connected && (
            <div className="account-safety">
              <ShieldCheck size={17} />
              No signatures or transfers
            </div>
          )}
          <div className="account-actions">
            <button className="primary" onClick={positions}>
              <Layers3 size={17} />
              View positions
            </button>
            <button
              className="outline"
              onClick={() => {
                switchTo(true)
                copied('')
              }}
            >
              <Repeat2 size={17} />
              Switch address
            </button>
          </div>
          <button className="account-back" onClick={() => choose('', false)}>
            <EyeOff size={16} />
            {connected ? 'Disconnect from Funnel' : 'Stop viewing'}
          </button>
        </div>
      )}
    </Dialog>
  )
}
