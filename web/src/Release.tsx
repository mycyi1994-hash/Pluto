import {
  ArrowUpRight,
  CirclePlay,
  ExternalLink,
  Github,
  ShieldCheck,
  ArrowRight,
  History,
  FlaskConical,
} from 'lucide-react'
import { useState } from 'react'
import { Dialog } from './Dialog'
import { networks, type Network } from './sdk'
import { allReceipts as records } from './receipts'
import './release.css'

export const repository = 'https://github.com/mycyi1994-hash/Pluto/tree/main'

export function Introduction({ proof, network }: { proof: () => void; network: Network }) {
  const [watch, show] = useState(false)
  return (
    <div className="studio-intro">
      <h1>
        Liquidity Studio<span>.</span>
      </h1>
      <p>
        {networks[network].version === 'v10' ? (
          'Onyx · Early v10 testnet preview.'
        ) : (
          <>Add liquidity to GnoSwap with one token through Funnel, a Gno.land realm.</>
        )}
      </p>
      <div className="release-links">
        {network === 'Onyx' && (
          <a
            href={networks.Onyx.home + (networks.Onyx.version === 'v11' ? ':strategies' : '')}
            target="_blank"
            rel="noreferrer"
          >
            Onyx {networks.Onyx.version} <ArrowUpRight size={15} />
          </a>
        )}
        <a href={networks.Mainnet.home} target="_blank" rel="noreferrer">
          Mainnet v11 <ArrowUpRight size={15} />
        </a>
        <button onClick={proof}>
          <ShieldCheck size={15} /> {records.length} receipts
        </button>
        <button aria-haspopup="dialog" onClick={() => show(true)}>
          <CirclePlay size={15} /> Watch demo
        </button>
        <a href={repository} target="_blank" rel="noreferrer">
          <Github size={15} />
          GitHub
        </a>
      </div>
      {watch && (
        <Dialog title="Funnel v11 on Gno.land" onClose={() => show(false)}>
          <video
            className="release-film"
            controls
            poster="/funnel-v11.png"
            playsInline
            autoPlay
            aria-label="Funnel v11 walkthrough with English narration and captions"
            src="/funnel-v11.mp4"
          >
            <track kind="captions" label="English" srcLang="en" src="/funnel-v11.vtt" />
          </video>
          <div className="row wrap film-links">
            <a href="/funnel-v11.txt" target="_blank" rel="noreferrer">
              Read transcript <ExternalLink size={14} />
            </a>
            <a href="/funnel-v11.mp4" target="_blank" rel="noreferrer">
              Open video <ArrowUpRight size={14} />
            </a>
          </div>
        </Dialog>
      )}
    </div>
  )
}

export function PositionGuide({
  network,
  proof,
  select,
}: {
  network: Network
  proof: () => void
  select: (n: Network) => void
}) {
  if (network === 'Onyx')
    return (
      <div className="testnet-guide row wrap">
        <span>Onyx testnet · Read-only position demo</span>
        <button onClick={() => select('Mainnet')}>
          Back to Mainnet <ArrowRight size={15} />
        </button>
      </div>
    )
  return (
    <section className="position-guide card">
      <div>
        <h2>
          <History size={19} />
          Mainnet history
        </h2>
        <p>
          See how strategy #1 opened three positions and closed them in one exit. Explore two earlier v9
          deposits.
        </p>
        <button className="link" onClick={proof}>
          Inspect {records.length} receipts <ArrowRight size={16} />
        </button>
      </div>
      <div>
        <h2>
          <FlaskConical size={19} />
          Practice on Onyx
        </h2>
        <p>Use the testnet demo account to preview a rebalance, reinvest fees, add funds or exit.</p>
        <button className="link" onClick={() => select('Onyx')}>
          Try Onyx position #51 <ArrowRight size={16} />
        </button>
      </div>
    </section>
  )
}
