import { expect, it, vi } from 'vitest'
vi.stubGlobal('window', {})
const { joinResults } = await import('../src/assistant/voice')
it('junta resultados sem repetir a frase', () => {
  expect(joinResults(['gastei', 'gastei 50', 'gastei 50 reais'])).toBe('gastei 50 reais')
  expect(joinResults(['gastei 30 no almoço', 'e 100 no mercado'])).toBe('gastei 30 no almoço e 100 no mercado')
  expect(joinResults(['gastei 50 reais', '50 reais'])).toBe('gastei 50 reais'); expect(joinResults([])).toBe('')
})
