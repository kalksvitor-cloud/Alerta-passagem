import { expect, it } from 'vitest'
import { interpret } from '../src/assistant/engine'
import { siriText } from '../src/lib/siri'
import { base } from './fixtures'
it('lê o texto do atalho', () => {
  expect(siriText('#texto=50%20reais%20no%20a%C3%A7ougue')).toBe('50 reais no açougue'); expect(siriText('#texto=100% ok')).toBe('100% ok')
  expect(siriText('#texto=%20')).toBeNull(); expect(siriText('#access_token=x')).toBeNull(); expect(siriText('#texto=' + 'a'.repeat(900))).toHaveLength(500)
})
it.each(['50 reais no restaurante', 'Restaurante 50 reais', 'Cinquenta reais no restaurante', 'R$ 50 no restaurante', '50 no restaurante'])('entende sem verbo: %s', (s) => {
  const r = interpret(s, base(), '2026-05-20'); if (r.type !== 'preview' || r.draft.type !== 'transactions') throw new Error(JSON.stringify(r))
  expect(r.draft.items.map((i) => [i.description, i.amount_cents, i.kind])).toEqual([['Restaurante', 5000, 'expense']])
})
