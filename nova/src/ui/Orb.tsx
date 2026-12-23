import { useEffect, useRef } from 'react'

export type OrbState = 'idle' | 'listening' | 'processing' | 'speaking'
export const ORB_LABEL: Record<OrbState, string> = { idle: 'Aguardando', listening: 'Ouvindo', processing: 'Processando', speaking: 'Respondendo' }
const CONF: Record<OrbState, { amp: number; speed: number; glow: number }> = {
  idle: { amp: 0.05, speed: 0.5, glow: 0.25 }, listening: { amp: 0.09, speed: 1.5, glow: 0.55 },
  processing: { amp: 0.035, speed: 3.4, glow: 0.4 }, speaking: { amp: 0.1, speed: 1.9, glow: 0.5 },
}

/** Esfera de vidro com ondas. `level` (0 a 1) vem da voz e aumenta as ondas em tempo real. */
export function Orb({ state, level, size = 200 }: { state: OrbState; level?: { current: number }; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null), st = useRef(state)
  st.current = state
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d')!, dpr = Math.min(window.devicePixelRatio || 1, 3), S = size * 1.5
    c.width = c.height = S * dpr; g.scale(dpr, dpr)
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, R = size / 2, C = S / 2
    let raf = 0, t = 0, last = performance.now(), amp = 0.05, speed = 0.5, glow = 0.25, lv = 0
    const wave = (x: number, k: number) => Math.sin(x * 2.1 + t * (1 + k * 0.35) + k * 2.1) * 0.65 + Math.sin(x * 3.7 - t * 0.8 + k) * 0.35
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000), s = CONF[st.current]; last = now
      const target = st.current === 'listening' ? (level?.current ?? 0) : st.current === 'speaking' ? 0.35 + 0.3 * Math.abs(Math.sin(now / 190) * Math.sin(now / 430)) : 0
      lv += (target - lv) * 0.2; amp += (s.amp + lv * 0.2 - amp) * 0.12; speed += (s.speed + lv * 2 - speed) * 0.08; glow += (s.glow + lv * 0.4 - glow) * 0.08
      t += dt * speed * (calm ? 0.25 : 1)
      const r = R * (0.96 + (calm ? 0 : Math.sin(now / 1400) * 0.012) + lv * 0.05)
      g.clearRect(0, 0, S, S)
      const halo = g.createRadialGradient(C, C, r * 0.8, C, C, S / 2)
      halo.addColorStop(0, `rgba(120,190,120,${glow})`); halo.addColorStop(1, 'rgba(120,190,120,0)')
      g.fillStyle = halo; g.fillRect(0, 0, S, S)
      if (st.current === 'listening' && !calm) for (let i = 0; i < 2; i++) { const q = (now / 1800 + i / 2) % 1; g.strokeStyle = `rgba(31,122,61,${0.28 * (1 - q)})`; g.lineWidth = 1.5; g.beginPath(); g.arc(C, C, r + q * (S / 2 - r - 2), 0, 7); g.stroke() }
      g.save(); g.beginPath(); g.arc(C, C, r, 0, 7); g.clip()
      const base = g.createLinearGradient(0, C - r, 0, C + r)
      base.addColorStop(0, '#6fbf6c'); base.addColorStop(0.42, '#bfe3b4'); base.addColorStop(1, '#eaf6e4')
      g.fillStyle = base; g.fillRect(C - r, C - r, 2 * r, 2 * r)
      for (const [k, y, a, col] of [[0, -0.06, 0.55, ['#a5d99b', '#7cc67a']], [1, 0.05, 0.7, ['#7ac477', '#4ea85a']], [2, 0.16, 0.55, ['#c9ecbd', '#6dbb6c']]] as const) {
        const f = g.createLinearGradient(0, C + y * r, 0, C + r); f.addColorStop(0, col[0]); f.addColorStop(1, col[1])
        g.globalAlpha = a; g.fillStyle = f; g.beginPath(); g.moveTo(C - r, C + r)
        for (let x = -1; x <= 1.001; x += 0.04) g.lineTo(C + x * r, C + r * (y + wave(x + k * 0.6, k) * amp * 2.4 * (1 - x * x * 0.45)))
        g.lineTo(C + r, C + r); g.fill()
      }
      g.globalAlpha = 1
      if (st.current === 'processing') { const sweep = g.createConicGradient(now / 320, C, C); sweep.addColorStop(0, 'rgba(255,255,255,0)'); sweep.addColorStop(0.25, 'rgba(255,255,255,.55)'); sweep.addColorStop(0.5, 'rgba(255,255,255,0)'); g.fillStyle = sweep; g.fillRect(C - r, C - r, 2 * r, 2 * r) }
      const shine = g.createRadialGradient(C - r * 0.35, C - r * 0.5, 0, C - r * 0.35, C - r * 0.5, r * 0.9)
      shine.addColorStop(0, 'rgba(255,255,255,.75)'); shine.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = shine; g.fillRect(C - r, C - r, 2 * r, 2 * r)
      const rim = g.createRadialGradient(C, C, r * 0.78, C, C, r); rim.addColorStop(0, 'rgba(255,255,255,0)'); rim.addColorStop(0.85, 'rgba(255,255,255,.35)'); rim.addColorStop(1, 'rgba(60,140,75,.45)')
      g.fillStyle = rim; g.fillRect(C - r, C - r, 2 * r, 2 * r); g.restore()
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [size, level])
  return <canvas ref={ref} aria-hidden className="pointer-events-none max-w-none" style={{ width: size * 1.5, height: size * 1.5, margin: -size * 0.25 }} />
}
