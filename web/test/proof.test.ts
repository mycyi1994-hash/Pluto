import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { before, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { hashHex } from '../src/simulate'
import { networks } from '../src/sdk'

// The browser bundles styles. Only render the markup for this offline test.
let proof: typeof import('../src/Proof')
before(async () => {
  const styles = registerHooks({
    load(url, context, next) {
      return url.endsWith('/proof.css')
        ? { format: 'module', source: '', shortCircuit: true }
        : next(url, context)
    },
  })
  try {
    proof = await import('../src/Proof')
  } finally {
    styles.deregister()
  }
})

test('the page starts with recorded values and a direct mainnet link for each receipt', () => {
  const { Proof, records } = proof
  const html = renderToStaticMarkup(createElement(Proof))
  assert.match(html, /Recorded values/)
  assert.match(html, /ZapInBlocks/)
  assert.match(html, /ZapOutMany/)
  assert.match(html, /#1615/)
  assert.match(html, /0.099517/)
  assert.doesNotMatch(html, /Matched/)
  assert.match(html, /\+0\.000006/)
  assert.match(html, /\+0\.000010/)
  assert.equal(new Set(records.map((tx) => tx.hash)).size, 8)
  for (const tx of records)
    assert.ok(html.includes(networks.Mainnet.rpc + '/tx?hash=0x' + hashHex(tx.hash)))
})

test('mainnet receipt verification checks hash, block, exact payout and gas and separates RPC failures', async (t) => {
  const { records, verify } = proof
  const raw = 'mock signed receipt'
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))
  const tx = {
    ...records.find((r) => r.height === 2327182)!,
    hash: btoa(String.fromCharCode(...new Uint8Array(digest))),
  }
  const signal = AbortSignal.timeout(5000)
  const original = {
    hash: tx.hash,
    tx: btoa(raw),
    height: '2327182',
    tx_result: {
      GasUsed: '275234838',
      ResponseBase: { Data: btoa('(1990688 int64)\n(0 int64)\n\n') },
    },
  }
  let response = original
  let offline = false
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, networks.Mainnet.rpc + '/tx?hash=0x' + hashHex(tx.hash))
    assert.equal(init.signal, signal)
    if (offline) throw Error('Network unavailable')
    return Response.json({ result: response })
  })
  assert.equal(await verify(tx, signal), 'Matched')
  for (const changed of [
    { hash: records[0].hash },
    { tx: btoa(raw + 'tampered') },
    { height: '2327183' },
    { tx_result: { ...original.tx_result, GasUsed: '275234839' } },
    {
      tx_result: {
        ...original.tx_result,
        ResponseBase: { Data: btoa('(1990687 int64)\n(0 int64)') },
      },
    },
    {
      tx_result: {
        ...original.tx_result,
        ResponseBase: { ...original.tx_result.ResponseBase, Error: 'revert' },
      },
    },
  ]) {
    response = { ...original, ...changed }
    assert.equal(await verify(tx, signal), 'Mismatch')
  }
  offline = true
  assert.equal(await verify(tx, signal), 'Unavailable')
})
