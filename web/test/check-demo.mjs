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
if (!preview) {
  for (const marker of [
    'ZapInBlocks',
    'ZapOutMany',
    'g1wmtukq7qfc2pkcwx6n9pny9slevn7pxq0dcvgz',
    'funnel-v11.mp4',
  ])
    assert.ok(code.includes(marker), marker)
  assert.match(code, /chain:"gnoland-1",version:"v11"/)
  const page = readFileSync(new URL('../index.html', root), 'utf8')
  assert.match(page, /src="\/assets\/index-[a-zA-Z0-9_-]+\.js"/)
  assert.match(page, /og:image/)
}
console.log('Read-only bundle contains simulation and no wallet or broadcast APIs.')
