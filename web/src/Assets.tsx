export const short = (s: string) => s.slice(0, 6) + '…' + s.slice(-4)
export const num = (x: number, d = 4) => x.toLocaleString('en-US', { maximumFractionDigits: d })
export function Coin({ i }: { i: number }) {
  return (
    <span aria-hidden className={'coin c' + i}>
      {i ? (
        <svg viewBox="0 0 32 32">
          <path
            d="M5 19C10 5 15 28 22 12M11 20C16 14 20 26 27 12"
            stroke="white"
            strokeWidth="3"
            fill="none"
            strokeLinecap="round"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 32 32">
          <path
            d="M7 12Q-1 8 6 6L11 9Q16 6 21 9L26 6Q33 8 25 12L20 23Q16 30 12 23Z"
            fill="none"
            stroke="#111"
            strokeWidth="2.2"
          />
          <circle cx="12" cy="14" r="2" />
          <circle cx="20" cy="14" r="2" />
          <path d="M14 20H18L16 23Z" />
        </svg>
      )}
    </span>
  )
}
export function Pair() {
  return (
    <div className="pair">
      <span className="coins">
        <Coin i={0} />
        <Coin i={1} />
      </span>
      wugnot / GNS <em>0.30%</em>
    </div>
  )
}
