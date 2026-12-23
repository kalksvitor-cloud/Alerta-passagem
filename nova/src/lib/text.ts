/** Minúsculas e sem acentos, para comparar textos. Preserva o comprimento (entrada em NFC). */
export const fold = (s: string) => s.split('').map((c) => c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().charAt(0) || ' ').join('')
export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
