import { memo, useEffect, useRef } from 'react'
import { motionOK } from './Motion'
import './liquidity-field.css'

const turn = 2 * Math.PI
const lime = '193,255,42'
const ice = '227,255,160'
const violet = '148,114,255'

// Project a twisting, flared surface. Both the static mesh and the paths
// followed by light use this projection, including the depth-dependent tilt.
function draw(canvas: HTMLCanvasElement, lights: HTMLDivElement) {
  const w = canvas.clientWidth
  const h = canvas.clientHeight
  const ctx = canvas.getContext('2d')
  if (!ctx || !w || !h) return
  const dpi = Math.min(devicePixelRatio, 2, Math.sqrt(5500000 / (w * h)))
  canvas.width = Math.round(w * dpi)
  canvas.height = Math.round(h * dpi)
  ctx.scale(dpi, dpi)
  const phone = w <= 840
  const cx = w * (phone ? 0.83 : w < 1240 ? 0.72 : 0.585)
  const cy = phone ? 157 : 166
  const spread = Math.max(w * 0.92, h * 1.35)
  const throat = phone ? 25 : 42
  const project = (t: number, a: number) => {
    const r = throat + spread * t ** 2.15
    const angle = a + (2.5 * Math.log(r / throat)) / 3
    const X = Math.cos(angle)
    const Y = Math.sin(angle)
    const z = 1 / (1 - 0.18 * t * Y)
    const x = r * X * z
    const y = r * Y * (0.54 + 0.12 * t) * z
    return [
      cx + x + 0.23 * y - r * 0.12,
      cy +
        y -
        0.25 * x +
        r * (0.06 + 0.28 * t + Math.min(t * 0.26, 0.065) * Math.sin(angle * 3 + t * 5)),
    ]
  }
  let seed = 583
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  function aura(x: number, y: number, size: number, rgb: string, alpha: number, squash = 1) {
    ctx!.save()
    ctx!.translate(x, y)
    ctx!.rotate(-0.25)
    ctx!.scale(1, squash)
    const g = ctx!.createRadialGradient(0, 0, 0, 0, 0, size)
    g.addColorStop(0, 'rgba(' + rgb + ',' + alpha + ')')
    g.addColorStop(1, 'rgba(' + rgb + ',0)')
    ctx!.fillStyle = g
    ctx!.fillRect(-size, -size, size * 2, size * 2)
    ctx!.restore()
  }
  aura(cx, cy, throat * 6, lime, 0.18, 0.53)
  aura(cx + 32, cy - 5, throat * 3, lime, 0.18, 0.53)
  // Fade concentric arcs into the opening so the light has a vanishing point.
  ctx.save()
  ctx.translate(cx - 0.12 * throat, cy + 0.06 * throat)
  ctx.transform(1, -0.25, 0.23 * 0.54, 0.54, 0, 0)
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, throat * 1.3)
  core.addColorStop(0, '#010403')
  core.addColorStop(0.5, '#060b05')
  core.addColorStop(0.72, '#536f1070')
  core.addColorStop(0.77, '#ddff7eaa')
  core.addColorStop(1, '#d0ff2800')
  ctx.fillStyle = core
  ctx.fillRect(-2 * throat, -2 * throat, 4 * throat, 4 * throat)
  for (let j = 0; j < 8; j++) {
    ctx.beginPath()
    ctx.arc(0, 0, throat * 0.89 ** j, j * 0.65, j * 0.65 + turn * 0.69)
    ctx.lineWidth = j ? 0.9 : 1.6
    ctx.strokeStyle = 'rgba(' + ice + ',' + 0.88 * 0.74 ** j + ')'
    ctx.stroke()
  }
  ctx.restore()
  const gradient = ctx.createLinearGradient(0, cy + 210, w, cy - 120)
  gradient.addColorStop(0, '#ae91ff')
  gradient.addColorStop(0.26, '#6453ac')
  gradient.addColorStop(0.43, '#8fbd60')
  gradient.addColorStop(0.59, '#dcff61')
  gradient.addColorStop(1, '#b2ec25')
  ctx.strokeStyle = gradient
  // Rings describe depth. Sparse luminous strands spiral inward between them.
  for (let j = 0; j < 47; j++) {
    const t = j / 46
    ctx.beginPath()
    for (let k = 0; k <= 240; k++) {
      const [x, y] = project(t, (k * turn) / 240)
      ctx.lineTo(x, y)
    }
    ctx.globalAlpha = (j % 6 === 0 ? 0.34 : 0.13) * (1.1 - 0.68 * t)
    ctx.lineWidth = j === 0 ? 1.5 : 0.8
    ctx.stroke()
  }
  const paths: string[] = []
  for (let j = 0; j < 156; j++) {
    const a = (j * turn) / 156
    const bright = j % 13 === 0
    let path = ''
    ctx.beginPath()
    for (let k = 0; k <= 76; k++) {
      const t = k / 76
      const [x, y] = project(t, a)
      ctx.lineTo(x, y)
      if (j % 4 === 0) path += (k ? ' L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)
    }
    ctx.globalAlpha = bright ? 0.54 : 0.065 + rnd() * 0.2
    ctx.lineWidth = bright ? 1.15 : 0.74
    ctx.stroke()
    if (j % 4 === 0) paths.push(path)
  }
  ctx.globalAlpha = 1
  for (let j = 0; j < 4400; j++) {
    const [x, y] = project(rnd(), rnd() * turn)
    if (x < 0 || x > w || y < 0 || y > h) continue
    const c = x < cx * 0.69 ? violet : j % 3 === 0 ? ice : lime
    const s = 0.5 + rnd() ** 4 * 1.5
    if (j % 43 === 0) aura(x, y, 7, c, 0.46)
    ctx.fillStyle = 'rgba(' + c + ',' + (0.17 + rnd() * 0.65) + ')'
    ctx.fillRect(x, y, s, s)
  }
  const stars = document.createDocumentFragment()
  for (const path of paths) {
    const star = document.createElement('i')
    star.style.offsetPath = 'path("' + path + '")'
    star.style.animationDuration = 6 + rnd() * 8 + 's'
    star.style.animationDelay = -rnd() * 14 + 's'
    stars.appendChild(star)
  }
  lights.replaceChildren(stars)
}

export const LiquidityField = memo(function LiquidityField() {
  const scene = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const lights = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const target = scene.current!
    const mesh = canvas.current!
    const dots = lights.current!
    const observer = new ResizeObserver(() => draw(mesh, dots))
    observer.observe(mesh)
    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || !motionOK()) return
      if (event.target instanceof Element) {
        for (const selector of [
          '.card,.demo-strategy,.strategy-card',
          '.primary,.copy-plan,.wallet,.demo-withdraw',
        ]) {
          const el = event.target.closest<HTMLElement>(selector)
          if (!el) continue
          const rect = el.getBoundingClientRect()
          el.style.setProperty('--light-x', event.clientX - rect.left + 'px')
          el.style.setProperty('--light-y', event.clientY - rect.top + 'px')
        }
      }
      const dx = event.clientX / innerWidth - 0.5
      const dy = event.clientY / innerHeight - 0.5
      target.style.transform =
        'perspective(1250px) translate3d(' +
        -dx * 32 +
        'px,' +
        -dy * 22 +
        'px,0) rotateX(' +
        dy * 2 +
        'deg) rotateY(' +
        -dx * 2 +
        'deg)'
    }
    const home = () => {
      target.style.transform = ''
    }
    window.addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', home)
    return () => {
      observer.disconnect()
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', home)
    }
  }, [])
  return (
    <div className="liquidity-field" aria-hidden>
      <div className="field-depth" ref={scene}>
        <canvas ref={canvas} />
        <div ref={lights} className="field-stream" />
      </div>
    </div>
  )
})
