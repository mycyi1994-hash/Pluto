import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
const preview = process.argv.includes('--v10')
const candidate = process.argv.includes('--v11')
const root = new URL(
  candidate ? '../dist-demo-v11/assets/' : preview ? '../dist-demo-v10/assets/' : '../dist-demo/assets/',
  import.meta.url,
)
const code = readdirSync(root)
  .filter((f) => f.endsWith('.js'))
  .map((f) => readFileSync(new URL(f, root), 'utf8'))
  .join('\n')
assert.match(code, /\.app\/simulate/)
assert.doesNotMatch(
  code,
  /\.adena\b|DoContract|AddEstablish|GetAccount|GetNetwork|broadcast_tx|signAndBroadcast|Connect Adena|Review in Adena/,
)
assert.equal(code.includes('Early v10 preview'), preview)
if (candidate) assert.match(code, /ZapInBlocks/)
console.log('Read-only bundle contains simulation and no wallet or broadcast APIs.')
