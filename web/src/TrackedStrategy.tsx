import { useEffect, useState } from 'react'
import { fmt } from './math'
import type { Holding } from './sdk'
import { positionVisits, signedAmount } from './tracking'
import './tracking.css'

const tokens = (x: bigint, y: bigint, format = fmt) => format(x) + ' wugnot · ' + format(y) + ' GNS'

export function VisitChanges({ p, viewer }: { p: Holding; viewer: string }) {
  const [visit, setVisit] = useState<ReturnType<typeof positionVisits.record>>()
  useEffect(() => setVisit(positionVisits.record(viewer, p)), [viewer, p])
  if (!visit) return null
  const d = visit.delta
  if (!d) return <div className="visit-note">Snapshot saved on this device.</div>
  const date = new Date(d.at)
  return (
    <div className="visit-changes">
      <div>
        <b>Since last visit</b>
        <time dateTime={date.toISOString()}>
          {date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
        </time>
      </div>
      <div>
        Principal
        <b>{d.x || d.y ? tokens(d.x, d.y, signedAmount) : 'Unchanged'}</b>
      </div>
      <div>
        Unclaimed fees
        <b>{d.f0 || d.f1 ? tokens(d.f0, d.f1, signedAmount) : 'Unchanged'}</b>
      </div>
      <div>
        Range
        <b className={d.crossed ? (d.active ? 'entered' : 'left') : ''}>
          {d.crossed
            ? d.active
              ? 'Entered range'
              : 'Left range'
            : d.active
              ? 'Still in range'
              : 'Still out of range'}
        </b>
      </div>
    </div>
  )
}
