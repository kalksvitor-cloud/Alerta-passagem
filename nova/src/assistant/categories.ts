import { fold } from '../lib/text'
import type { Category, Data, Kind } from '../lib/types'

/** Palavras (sem acento) que indicam cada categoria padrão. "*" no fim = prefixo. */
const WORDS: Record<string, string> = {
  'Alimentação': 'aliment* almoc* jant* lanch* restaurante* supermercado* mercado* mercadinho* mercearia feira hortifruti padaria* pao paes pizza* hamburguer* hamburgueria ifood rappi comida* cafe cafeteria bar churrasc* acougue carne* sorvete* acai doce* bolo* refeic* marmita* delivery sushi pastel cerveja* bebida* atacadao carrefour assai mcdonalds burger',
  'Transporte': 'transport* gasolina combustivel etanol alcool diesel posto uber taxi onibus metro trem passage* bilhete estacionament* pedagio oficina mecanico pneu* ipva carro moto cabify bicicleta gasosa brt',
  'Moradia': 'moradia aluguel condominio iptu casa reforma* financiamento diarista faxina* movel moveis encanador eletricista',
  'Saúde': 'saude farmacia* drogaria* remedio* medic* consulta* dentista exame* hospital academia psicolog* terapia vacina* plano fisioterap* oculos',
  'Lazer': 'lazer cinema show* teatro festa* viage* hotel passeio* jogo* parque balada livro* hospedagem airbnb praia ingresso*',
  'Compras': 'compras roupa* sapato* tenis camisa* calca* presente* shopping amazon shopee shein celular notebook computador eletron* tv televisao geladeira fogao perfume* loja* aliexpress',
  'Assinaturas': 'assinatura* netflix spotify disney prime hbo max youtube icloud globoplay deezer chatgpt streaming mensalidade*',
  'Serviços': 'servico* internet luz energia agua gas telefone celpe cemig copasa enel sabesp wifi barbeiro barbearia cabeleireir* salao manicure lavanderia',
  'Educação': 'educac* escola* faculdade curso* matricula material aula* universidade apostila*',
  'Salário': 'salario* pagamento holerite ordenado decimo ferias adiantamento',
  'Renda extra': 'extra* freela* freelance* bico* comiss* venda* vendi bonus projeto*',
  'Outras receitas': 'reembolso* rendimento* dividendo* cashback juros presente* premio heranca restituic* pix',
}
const INCOME = new Set(['Salário', 'Renda extra', 'Outras receitas'])
const hits = (word: string, pat: string) => (pat.endsWith('*') ? word.startsWith(pat.slice(0, -1)) : word === pat)
export const words = (s: string) => fold(s.normalize('NFC')).match(/[a-z0-9]+/g) ?? []

/** Categoria citada pelo próprio nome (inclui as personalizadas). */
export function categoryByName(text: string, cats: Category[]): Category | null {
  const w = ` ${words(text).join(' ')} `
  return [...cats].sort((a, b) => b.name.length - a.name.length).find((c) => { const n = words(c.name).join(' '); return n && w.includes(` ${n} `) }) ?? null
}
/** Nome da categoria padrão sugerida pelas palavras do texto. A primeira palavra reconhecida vence. */
export function defaultCategory(text: string, kind?: Kind): string | null {
  for (const w of words(text)) for (const [name, list] of Object.entries(WORDS)) {
    if (kind && INCOME.has(name) !== (kind === 'income')) continue
    if (list.split(' ').some((p) => hits(w, p))) return name
  }
  return null
}
/** Ordem: o que você já usou antes, nome da categoria, palavras-chave. Sem indício, devolve null. */
export function classify(text: string, kind: Kind, d: Data): string | null {
  const cats = d.categories.filter((c) => c.kind === kind), key = words(text).join(' ')
  if (key) {
    const past = d.transactions.filter((t) => t.kind === kind && t.category_id && words(t.description).join(' ') === key)
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0]
    if (past) return past.category_id
  }
  const named = categoryByName(text, cats)
  if (named) return named.id
  const def = defaultCategory(text, kind)
  return def ? cats.find((c) => fold(c.name) === fold(def))?.id ?? null : null
}
export function guessKind(text: string, d: Data): Kind | null {
  const c = categoryByName(text, d.categories)
  if (c) return c.kind
  const def = defaultCategory(text)
  return def ? (INCOME.has(def) ? 'income' : 'expense') : null
}
