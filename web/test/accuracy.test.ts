import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import quotes from '../../docs/evidence/mainnet-v11-previews.json'
import receipts from '../../docs/evidence/mainnet-v11.json'
import { compareStrategy, tokenAmount } from '../src/accuracy'
import { QuoteComparison, StrategyJourney } from '../src/StrategyJourney'

test('strategy #1 compares all six token amounts with the recorded pre-sign quotes', () => {
  const rows = compareStrategy()
  assert.ok(rows)
  assert.deepEqual(
    rows.map(({ label, token, quote, executed, difference }) => [
      label,
      token,
      tokenAmount(quote),
      tokenAmount(executed),
      difference,
    ]),
    [
      ['Swap input', 'wugnot', '0.053466', '0.053466', 0n],
      ['Swap output', 'GNS', '0.217491', '0.217491', 0n],
      ['Entry refund', 'wugnot', '0.000000', '0.000000', 0n],
      ['Entry refund', 'GNS', '0.000000', '0.000000', 0n],
      ['Exit payout', 'wugnot', '0.099517', '0.099517', 0n],
      ['Exit remainder', 'GNS', '0.000000', '0.000000', 0n],
    ],
  )
})

test('absolute differences preserve one micro-unit in either direction', () => {
  const altered = structuredClone(quotes)
  const { ZapInBlocks: entry, ZapOutMany: exit } = altered.previews
  entry.output = entry.output.replace('53466', '53465').replace('(0 int64)', '(7 int64)')
  exit.output = exit.output.replace('99517', '99518')
  const rows = compareStrategy(altered)
  assert.ok(rows)
  assert.deepEqual(
    rows.map((r) => r.difference),
    [1n, 0n, 7n, 0n, 1n, 0n],
  )
  assert.equal(tokenAmount(rows[4].difference), '0.000001')
  assert.equal(rows[4].executed, 99517n)
})

test('unrelated or incomplete evidence never yields a zero difference', () => {
  const altered = structuredClone(quotes)
  altered.previews.ZapOutMany.subsequent_tx = altered.previews.ZapInBlocks.subsequent_tx
  assert.equal(compareStrategy(altered), null)
  assert.equal(compareStrategy({ ...quotes, network: 'onyx-1' }), null)
  assert.equal(compareStrategy({ ...quotes, path: quotes.path.replace('v11', 'v9') }), null)
  const incomplete = structuredClone(receipts)
  incomplete.transactions.ZapInBlocks.output = incomplete.transactions.ZapInBlocks.output.replace(
    '(0 int64)',
    '',
  )
  assert.equal(compareStrategy(quotes, incomplete), null)
})

test('the comparison distinguishes recorded evidence from RPC verification', () => {
  const render = (status: 'Recorded' | 'Unavailable' | 'Mismatch') =>
    renderToStaticMarkup(
      createElement(StrategyJourney, { checks: ['Recorded', status], copy() {} }),
    )
  for (const status of ['Recorded', 'Unavailable'] as const) {
    const html = render(status)
    assert.match(html, /Recorded receipts compared with pre-sign quotes/)
    assert.match(html, /6 of 6 amounts matched/)
    assert.equal(html.match(/class="fill-amount"/g)?.length, 6)
    assert.doesNotMatch(html, /download=|<table|0\.000000|JSON/)
  }
  assert.doesNotMatch(render('Mismatch'), /class="fill-amount"/)
  assert.match(render('Mismatch'), /receipt mismatch/)
})

test('a quote variance shows both values and signed difference', () => {
  const altered = structuredClone(quotes)
  const entry = altered.previews.ZapInBlocks
  entry.output = entry.output.replace('53466', '53465').replace('(0 int64)', '(7 int64)')
  const rows = compareStrategy(altered)
  assert.ok(rows)
  const html = renderToStaticMarkup(createElement(QuoteComparison, { mismatch: false, rows }))
  assert.match(html, /4 of 6 amounts matched/)
  assert.match(html, /Quoted 0\.053465 wugnot/)
  assert.match(html, /0\.053466/)
  assert.match(html, /Difference \+0\.000001 wugnot/)
  assert.match(html, /Difference −0\.000007 wugnot/)
})
