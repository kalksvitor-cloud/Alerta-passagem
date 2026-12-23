import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

interface Recognition extends EventTarget {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number; start(): void; stop(): void; abort(): void
  onstart: (() => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
}
type Ctor = new () => Recognition
const w = window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor }
const Rec = w.SpeechRecognition ?? w.webkitSpeechRecognition
const mobile = /iphone|ipad|android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /mac/i.test(navigator.userAgent))
export const voiceSupported = !!Rec
/** No iOS 27 tocar qualquer som, ou ditar pela segunda vez, pode travar o reconhecimento (WebKit 321436). */
export const ios = /iphone|ipad/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /mac/i.test(navigator.userAgent))
const STUCK = 'O iPhone interrompeu o reconhecimento de voz. Toque no microfone verde: o teclado abre e você fala pelo microfone dele.'

const TIP = 'Toque no campo de texto e use o microfone do teclado para ditar.'
const ERRORS: Record<string, string> = {
  'not-allowed': `O microfone está bloqueado para o NOVA. Libere nas permissões do navegador. ${TIP}`,
  'service-not-allowed': `O reconhecimento de voz não está disponível neste modo do aparelho. ${TIP}`,
  'audio-capture': 'Nenhum microfone foi encontrado.', network: `O reconhecimento de voz precisa de internet. ${TIP}`,
  'no-speech': 'Não ouvi nada. Toque na esfera e fale de novo.', 'language-not-supported': `Português não está disponível no reconhecimento deste navegador. ${TIP}`, silent: `O microfone não respondeu. ${TIP}`,
}

/** Alguns aparelhos repetem a frase crescente em vários resultados: junta sem duplicar. */
export function joinResults(parts: string[]) {
  let out = ''
  for (const p of parts.map((x) => x.trim()).filter(Boolean)) out = !out || p.toLowerCase().startsWith(out.toLowerCase()) ? p : out.toLowerCase().endsWith(p.toLowerCase()) ? out : `${out} ${p}`
  return out
}

/** Uma escuta por toque: começa no gesto do usuário e termina sozinha na pausa da fala. */
export function useVoice(cb: { onFinal: (t: string) => void; onError: (m: string) => void }) {
  const [starting, setStarting] = useState(false), [listening, setListening] = useState(false), [interim, setInterim] = useState(''), [speaking, setSpeaking] = useState(false), [keyboard, setKeyboard] = useState(false)
  const level = useRef(0), rec = useRef<Recognition | null>(null), stopMeter = useRef<() => void>(() => {}), cbs = useRef(cb), said = useRef(0), ending = useRef<() => void>(() => {})
  cbs.current = cb

  const meter = useCallback(async () => {
    // No celular o microfone é exclusivo do reconhecimento; lá a esfera reage às palavras reconhecidas.
    if (mobile || !navigator.mediaDevices) return
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!rec.current) return stream.getTracks().forEach((t) => t.stop())
      const ctx = new AudioContext(), an = ctx.createAnalyser(), buf = new Uint8Array(256); an.fftSize = 512; ctx.createMediaStreamSource(stream).connect(an)
      let raf = 0
      const tick = () => { an.getByteTimeDomainData(buf); let s = 0; for (const b of buf) s += ((b - 128) / 128) ** 2; level.current = Math.min(1, Math.sqrt(s / buf.length) * 5); raf = requestAnimationFrame(tick) }
      tick(); stopMeter.current = () => { cancelAnimationFrame(raf); stream.getTracks().forEach((t) => t.stop()); void ctx.close(); level.current = 0; stopMeter.current = () => {} }
    } catch { /* sem medidor: o reconhecimento continua */ }
  }, [])

  const hush = useCallback(() => { said.current++; if (!ios) window.speechSynthesis?.cancel(); setSpeaking(false) }, [])
  const stop = useCallback(() => ending.current(), [])
  const cancel = useCallback(() => { const r = rec.current; rec.current = null; r?.abort(); stopMeter.current(); level.current = 0; setStarting(false); setListening(false); setInterim('') }, [])

  const listen = useCallback(() => {
    if (rec.current) return
    hush()
    if (!Rec) return cbs.current.onError(`Este navegador não oferece reconhecimento de voz. ${TIP}`)
    const r = new Rec(); let text = '', failed = false, decay: ReturnType<typeof setInterval> | undefined
    r.lang = 'pt-BR'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1
    const finish = (err?: string) => {
      clearTimeout(dog); clearTimeout(cap); clearTimeout(tail); clearInterval(decay)
      if (rec.current !== r) return
      rec.current = null; stopMeter.current(); level.current = 0; setStarting(false); setListening(false); setInterim('')
      if (err && ios && /aborted|silent|service-not-allowed/.test(err)) { failed = true; r.abort(); setKeyboard(true); cbs.current.onError(`${STUCK} (código: ${err})`) }
      else if (err) { failed = true; r.abort(); cbs.current.onError(`${ERRORS[err] ?? `O reconhecimento de voz foi interrompido. Toque para tentar de novo. ${TIP}`} (código: ${err})`) }
      else if (!failed) text.trim() ? cbs.current.onFinal(text.trim()) : cbs.current.onError(ERRORS['no-speech'])
    }
    let tail: ReturnType<typeof setTimeout> | undefined
    // O iOS às vezes não avisa que terminou: depois de pedir para parar, conclui com o que já foi entendido.
    const end = () => { clearTimeout(dog); clearTimeout(tail); tail = setTimeout(() => { if (rec.current === r) { finish(); r.abort() } }, 1200); try { r.stop() } catch { /* já parado */ } }
    ending.current = end
    // Prazo longo: na primeira vez o aparelho mostra pedidos de permissão antes de começar.
    let dog = setTimeout(() => finish('silent'), 25_000)
    const cap = setTimeout(end, 45_000)
    r.onstart = () => { clearTimeout(dog); setStarting(false); setListening(true); void meter(); if (mobile) decay = setInterval(() => { level.current = Math.max(0.12, level.current * 0.85) }, 90); dog = setTimeout(() => (text ? end() : finish(ios ? 'silent' : 'no-speech')), ios ? 8000 : 12_000) }
    r.onresult = (e) => { clearTimeout(dog); text = joinResults(Array.from(e.results).map((x) => x[0].transcript)); if (mobile) level.current = 0.8; setInterim(text); dog = setTimeout(end, e.results[e.results.length - 1]?.isFinal ? 900 : 2200) }
    r.onerror = (e) => finish(text && /no-speech|aborted|network/.test(e.error) ? undefined : e.error)
    r.onend = () => finish()
    rec.current = r; setStarting(true)
    try { r.start() } catch { finish('silent') }
  }, [hush, meter])

  const speak = useCallback((t: string) => {
    const s = window.speechSynthesis; if (!s || ios) return
    hush(); const mine = said.current, u = new SpeechSynthesisUtterance(t.replace(/[“”]/g, '')), voices = s.getVoices().filter((v) => /^pt[-_]br/i.test(v.lang))
    u.lang = 'pt-BR'; u.voice = voices.find((v) => /natural|enhanced|premium|luciana|google/i.test(v.name)) ?? voices[0] ?? null; u.rate = 1.05
    const end = () => { if (said.current === mine) setSpeaking(false) }
    u.onstart = () => { if (said.current === mine) setSpeaking(true) }; u.onend = end; u.onerror = end
    s.speak(u); setTimeout(end, 2000 + t.length * 110)
  }, [hush])

  // O celular só libera a voz de resposta depois de um toque. Faz isso num toque comum, longe do microfone,
  // porque falar e ouvir ao mesmo tempo derruba o reconhecimento.
  useEffect(() => {
    if (ios) return
    const unlock = () => { if (rec.current || !window.speechSynthesis) return; document.removeEventListener('click', unlock); const u = new SpeechSynthesisUtterance(' '); u.volume = 0; window.speechSynthesis.speak(u) }
    document.addEventListener('click', unlock)
    return () => document.removeEventListener('click', unlock)
  }, [])

  // Nunca escuta em segundo plano.
  useEffect(() => {
    const off = () => { if (document.visibilityState === 'hidden') { cancel(); hush() } }
    document.addEventListener('visibilitychange', off); window.addEventListener('pagehide', off)
    return () => { document.removeEventListener('visibilitychange', off); window.removeEventListener('pagehide', off); cancel(); hush() }
  }, [cancel, hush])
  return useMemo(() => ({ keyboard, starting, listening, interim, speaking, level, listen, stop, cancel, speak, hush }), [keyboard, starting, listening, interim, speaking, listen, stop, cancel, speak, hush])
}
