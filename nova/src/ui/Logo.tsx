import { useId } from 'react'
export const Logo = ({ size = 30 }: { size?: number }) => { const id = useId(); return <span className="inline-flex items-center gap-2 font-bold tracking-tight" style={{ fontSize: size * 0.72 }}>
  <svg width={size * 1.15} height={size * 0.55} viewBox="0 0 46 22" aria-hidden><defs><linearGradient id={id} x1="0" x2="1"><stop stopColor="#1a6633" /><stop offset="1" stopColor="#63b56a" /></linearGradient></defs><path fill={`url(#${id})`} d="M0 19C8 17 12 3 22 3c8 0 11 7 24 1-7 12-15 13-23 10C15 11 11 19 0 19Z" /></svg>NOVA</span> }
