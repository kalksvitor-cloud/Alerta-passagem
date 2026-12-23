import { expect, it } from 'vitest'
import { transactionsCsv } from '../src/lib/backup'
import { keyProblem } from '../src/lib/key'
import { base, tx } from './fixtures'
const jwt = (role: string) => `a.${btoa(JSON.stringify({ role }))}.c`
it('recusa chaves administrativas', () => { expect(keyProblem('sb_secret_x')).toBeTruthy(); expect(keyProblem(jwt('service_role'))).toBeTruthy(); expect(keyProblem(jwt('anon'))).toBeNull(); expect(keyProblem('sb_publishable_x')).toBeNull() })
it('CSV brasileiro e sem fórmulas', () => { const c = transactionsCsv(base(), [tx({ description: '=1+1;"x"', amount_cents: 123456 })]); expect(c).toContain(`"'=1+1;""x"""`); expect(c).toContain('-1234,56') })
