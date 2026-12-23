/** Erro com mensagem pronta para mostrar ao usuário. */
export class AppError extends Error { constructor(message: string, public code = '') { super(message) } }

const LIMITS: [RegExp, string][] = [
  [/categories_name_uq/, 'Já existe uma categoria com esse nome.'],
  [/cards|card_id/, 'Este cartão tem lançamentos ou recorrências. Arquive-o em vez de excluir.'],
]
export function toAppError(e: { message?: string; code?: string; name?: string } | null | undefined): AppError {
  const m = e?.message ?? '', c = e?.code ?? ''
  if (/timeout|timed out|abort/i.test(m + (e?.name ?? ''))) return new AppError('O banco de dados demorou a responder e não confirmou a operação. Tente de novo: não haverá duplicidade.', 'network')
  if (/fetch|network|load failed|connection/i.test(m)) return new AppError('Sem conexão com o banco de dados. Nada foi confirmado; tente de novo quando a internet voltar.', 'network')
  if (/invalid login credentials/i.test(m)) return new AppError('E-mail ou senha incorretos.')
  if (/email not confirmed/i.test(m)) return new AppError('Confirme seu e-mail antes de entrar (ou marque “Auto Confirm User” ao criar a conta no Supabase).')
  if (/rate limit|too many/i.test(m)) return new AppError('Muitas tentativas. Aguarde alguns minutos.')
  if (/different from the old/i.test(m)) return new AppError('A nova senha precisa ser diferente da atual.')
  if (/password/i.test(m)) return new AppError('Senha recusada. Use pelo menos 8 caracteres, com letras e números.')
  if (c === 'PGRST301' || c === 'PGRST303' || c === '42501' || /jwt/i.test(m)) return new AppError('Sua sessão expirou. Entre novamente.', 'auth')
  if (c === 'PGRST202' || c === 'PGRST205' || c === '42P01') return new AppError('O banco de dados ainda não foi preparado: execute o arquivo SQL do NOVA no Supabase.', 'schema')
  if (c === '23505' || c === '23503') return new AppError(LIMITS.find(([r]) => r.test(m))?.[1] ?? 'O registro está vinculado a outros dados ou já existe.', c)
  // Mensagens escritas por nós nas funções do banco começam em português e não citam constraints.
  if ((c === '23514' || c === 'P0002' || c === '22023') && !/constraint|relation/.test(m)) return new AppError(m, c)
  if (c.startsWith('23') || c.startsWith('22')) return new AppError('Algum campo tem um valor inválido. Revise os dados.', c)
  return new AppError(m ? `Não foi possível concluir: ${m}` : 'Não foi possível concluir a operação.')
}
