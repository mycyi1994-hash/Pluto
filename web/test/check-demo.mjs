import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
const root = new URL('../dist-demo/assets/', import.meta.url)
const code = readdirSync(root)
  .filter((f) => f.endsWith('.js'))
  .map((f) => readFileSync(new URL(f, root), 'utf8'))
  .join('\n')
assert.match(code, /\.app\/simulate/)
assert.doesNotMatch(
  code,
  /\.adena\b|DoContract|AddEstablish|GetAccount|GetNetwork|broadcast_tx|signAndBroadcast|Connect Adena|Review in Adena/,
)
console.log('Read-only bundle contains simulation and no wallet or broadcast APIs.')
