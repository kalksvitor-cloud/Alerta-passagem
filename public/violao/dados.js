/*
 * Meu Violão — conteúdo do caderno.
 *
 * ESTE ARQUIVO É O LUGAR PARA AJUSTAR OS ACORDES CONFORME A APOSTILA DO PROFESSOR.
 *
 * Como ler uma formação:
 *   casas: da 6ª corda (Mi grave) até a 1ª corda (Mi aguda), separadas por espaço.
 *          x = corda não tocada · 0 = corda solta · número = casa
 *   dedos: mesma ordem. 0 = nenhum dedo · 1 indicador · 2 médio · 3 anelar · 4 mínimo
 *   pestana: { casa, de, ate } — cordas cobertas pelo dedo 1 (ex.: de 6 até 1)
 *   origem: 'apostila' quando a formação foi conferida com o material do professor;
 *           'padrao' enquanto for a formação tradicional ainda não conferida.
 */

const NOMES_NOTAS = { C: 'Dó', D: 'Ré', E: 'Mi', F: 'Fá', G: 'Sol', A: 'Lá', B: 'Si' };

function f(casas, dedos, pestana) {
  const p = (s) => s.trim().split(/\s+/).map((v) => (v === 'x' ? -1 : Number(v)));
  return { casas: p(casas), dedos: p(dedos), pestana: pestana || null };
}

const ACORDES = {
  // ---------- Maiores naturais ----------
  C:  { tipo: 'maior', notas: ['C', 'E', 'G'],  forma: f('x 3 2 0 1 0', '0 3 2 0 1 0') },
  D:  { tipo: 'maior', notas: ['D', 'F#', 'A'], forma: f('x x 0 2 3 2', '0 0 0 1 3 2') },
  E:  { tipo: 'maior', notas: ['E', 'G#', 'B'], forma: f('0 2 2 1 0 0', '0 2 3 1 0 0') },
  F:  { tipo: 'maior', notas: ['F', 'A', 'C'],  forma: f('1 3 3 2 1 1', '1 3 4 2 1 1', { casa: 1, de: 6, ate: 1 }) },
  G:  { tipo: 'maior', notas: ['G', 'B', 'D'],  forma: f('3 2 0 0 0 3', '2 1 0 0 0 3') },
  A:  { tipo: 'maior', notas: ['A', 'C#', 'E'], forma: f('x 0 2 2 2 0', '0 0 1 2 3 0') },
  B:  { tipo: 'maior', notas: ['B', 'D#', 'F#'], forma: f('x 2 4 4 4 2', '0 1 2 3 4 1', { casa: 2, de: 5, ate: 1 }) },

  // ---------- Menores naturais ----------
  Cm: { tipo: 'menor', notas: ['C', 'Eb', 'G'], forma: f('x 3 5 5 4 3', '0 1 3 4 2 1', { casa: 3, de: 5, ate: 1 }) },
  Dm: { tipo: 'menor', notas: ['D', 'F', 'A'],  forma: f('x x 0 2 3 1', '0 0 0 2 3 1') },
  Em: { tipo: 'menor', notas: ['E', 'G', 'B'],  forma: f('0 2 2 0 0 0', '0 2 3 0 0 0') },
  Fm: { tipo: 'menor', notas: ['F', 'Ab', 'C'], forma: f('1 3 3 1 1 1', '1 3 4 1 1 1', { casa: 1, de: 6, ate: 1 }) },
  Gm: { tipo: 'menor', notas: ['G', 'Bb', 'D'], forma: f('3 5 5 3 3 3', '1 3 4 1 1 1', { casa: 3, de: 6, ate: 1 }) },
  Am: { tipo: 'menor', notas: ['A', 'C', 'E'],  forma: f('x 0 2 2 1 0', '0 0 2 3 1 0') },
  Bm: { tipo: 'menor', notas: ['B', 'D', 'F#'], forma: f('x 2 4 4 3 2', '0 1 3 4 2 1', { casa: 2, de: 5, ate: 1 }) },

  // ---------- Outros acordes usados nos campos harmônicos ----------
  'F#':  { tipo: 'maior', notas: ['F#', 'A#', 'C#'], forma: f('2 4 4 3 2 2', '1 3 4 2 1 1', { casa: 2, de: 6, ate: 1 }) },
  Bb:    { tipo: 'maior', notas: ['Bb', 'D', 'F'],   forma: f('x 1 3 3 3 1', '0 1 2 3 4 1', { casa: 1, de: 5, ate: 1 }) },
  'C#m': { tipo: 'menor', notas: ['C#', 'E', 'G#'],  forma: f('x 4 6 6 5 4', '0 1 3 4 2 1', { casa: 4, de: 5, ate: 1 }) },
  'D#m': { tipo: 'menor', notas: ['D#', 'F#', 'A#'], forma: f('x 6 8 8 7 6', '0 1 3 4 2 1', { casa: 6, de: 5, ate: 1 }) },
  'F#m': { tipo: 'menor', notas: ['F#', 'A', 'C#'],  forma: f('2 4 4 2 2 2', '1 3 4 1 1 1', { casa: 2, de: 6, ate: 1 }) },
  'G#m': { tipo: 'menor', notas: ['G#', 'B', 'D#'],  forma: f('4 6 6 4 4 4', '1 3 4 1 1 1', { casa: 4, de: 6, ate: 1 }) },

  // Diminutos (tríade: fundamental, terça menor e quinta diminuta)
  Bdim:    { tipo: 'dim', notas: ['B', 'D', 'F'],    forma: f('x 2 3 4 3 x', '0 1 2 4 3 0') },
  'C#dim': { tipo: 'dim', notas: ['C#', 'E', 'G'],   forma: f('x 4 5 6 5 x', '0 1 2 4 3 0') },
  'D#dim': { tipo: 'dim', notas: ['D#', 'F#', 'A'],  forma: f('x 6 7 8 7 x', '0 1 2 4 3 0') },
  Edim:    { tipo: 'dim', notas: ['E', 'G', 'Bb'],   forma: f('0 1 2 0 x x', '0 1 2 0 0 0') },
  'F#dim': { tipo: 'dim', notas: ['F#', 'A', 'C'],   forma: f('x x 4 2 1 2', '0 0 4 2 1 3') },
  'G#dim': { tipo: 'dim', notas: ['G#', 'B', 'D'],   forma: f('x x 6 4 3 4', '0 0 4 2 1 3') },
  'A#dim': { tipo: 'dim', notas: ['A#', 'C#', 'E'],  forma: f('x 1 2 3 2 x', '0 1 2 4 3 0') },
};

// Todas as formações acima são as tradicionais e ainda não foram conferidas com a apostila.
// Ao conferir um acorde, troque para origem: 'apostila' (ex.: ACORDES.C.origem = 'apostila').
Object.values(ACORDES).forEach((a) => { if (!a.origem) a.origem = 'padrao'; });

const GRUPOS_ACORDES = [
  { titulo: 'Maiores', ids: ['C', 'D', 'E', 'F', 'G', 'A', 'B'] },
  { titulo: 'Menores', ids: ['Cm', 'Dm', 'Em', 'Fm', 'Gm', 'Am', 'Bm'] },
  { titulo: 'Sustenidos e bemóis dos campos', ids: ['F#', 'Bb', 'C#m', 'D#m', 'F#m', 'G#m'] },
  { titulo: 'Diminutos (7º grau)', ids: ['Bdim', 'C#dim', 'D#dim', 'Edim', 'F#dim', 'G#dim', 'A#dim'] },
];

const CAMPOS = [
  { id: 'C', nome: 'Dó maior', escala: ['C', 'D', 'E', 'F', 'G', 'A', 'B'], acordes: ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim'] },
  { id: 'D', nome: 'Ré maior', escala: ['D', 'E', 'F#', 'G', 'A', 'B', 'C#'], acordes: ['D', 'Em', 'F#m', 'G', 'A', 'Bm', 'C#dim'] },
  { id: 'E', nome: 'Mi maior', escala: ['E', 'F#', 'G#', 'A', 'B', 'C#', 'D#'], acordes: ['E', 'F#m', 'G#m', 'A', 'B', 'C#m', 'D#dim'] },
  { id: 'F', nome: 'Fá maior', escala: ['F', 'G', 'A', 'Bb', 'C', 'D', 'E'], acordes: ['F', 'Gm', 'Am', 'Bb', 'C', 'Dm', 'Edim'] },
  { id: 'G', nome: 'Sol maior', escala: ['G', 'A', 'B', 'C', 'D', 'E', 'F#'], acordes: ['G', 'Am', 'Bm', 'C', 'D', 'Em', 'F#dim'] },
  { id: 'A', nome: 'Lá maior', escala: ['A', 'B', 'C#', 'D', 'E', 'F#', 'G#'], acordes: ['A', 'Bm', 'C#m', 'D', 'E', 'F#m', 'G#dim'] },
  { id: 'B', nome: 'Si maior', escala: ['B', 'C#', 'D#', 'E', 'F#', 'G#', 'A#'], acordes: ['B', 'C#m', 'D#m', 'E', 'F#', 'G#m', 'A#dim'] },
];

const GRAUS = [
  { romano: 'I',    tipo: 'Maior',     funcao: 'Tônica' },
  { romano: 'ii',   tipo: 'Menor',     funcao: 'Subdominante' },
  { romano: 'iii',  tipo: 'Menor',     funcao: 'Tônica' },
  { romano: 'IV',   tipo: 'Maior',     funcao: 'Subdominante' },
  { romano: 'V',    tipo: 'Maior',     funcao: 'Dominante' },
  { romano: 'vi',   tipo: 'Menor',     funcao: 'Tônica (relativo menor)' },
  { romano: 'vii°', tipo: 'Diminuto',  funcao: 'Dominante' },
];

/*
 * Aulas. Blocos possíveis:
 *   { t: 'texto', html }            parágrafos
 *   { t: 'dica', html }             destaque
 *   { t: 'acordes', ids: [...] }    diagramas
 *   { t: 'notas', notas: [...] }    sequência de notas em destaque
 *   { t: 'braco', notas: [...], titulo }  botão para ver no braço
 */
const AULAS = [
  {
    id: 'conhecendo',
    titulo: 'Conhecendo o violão',
    resumo: 'Cordas, casas e a numeração dos dedos.',
    minutos: 5,
    blocos: [
      { t: 'texto', html: '<p>O violão tem <b>6 cordas</b>. Elas são numeradas de baixo para cima, olhando o instrumento no colo: a <b>1ª corda</b> é a mais fina (Mi aguda) e a <b>6ª corda</b> é a mais grossa (Mi grave).</p>' },
      { t: 'notas', titulo: 'Cordas soltas, da 6ª à 1ª', notas: ['E', 'A', 'D', 'G', 'B', 'E'] },
      { t: 'dica', html: 'Para decorar as cordas soltas: <b>Mi – Lá – Ré – Sol – Si – Mi</b>.' },
      { t: 'texto', html: '<p>As <b>casas</b> são os espaços entre os trastes (as barrinhas de metal do braço). A casa 1 é a mais próxima da cabeça do violão.</p><p>Na mão que forma os acordes, os dedos são numerados: <b>1</b> indicador, <b>2</b> médio, <b>3</b> anelar e <b>4</b> mínimo. O polegar fica atrás do braço, como apoio.</p>' },
      { t: 'dica', html: 'Aperte a corda <b>perto do traste</b>, dentro da casa, com a ponta do dedo. O som fica limpo com menos força.' },
    ],
    exercicios: [
      { p: 'Qual é a corda mais fina do violão?', opcoes: ['1ª corda', '6ª corda', '3ª corda'], certa: 0, explica: 'A 1ª corda é a mais fina (Mi aguda).' },
      { p: 'Qual a nota da 5ª corda solta?', opcoes: ['Mi', 'Lá', 'Ré'], certa: 1, explica: 'Mi – Lá – Ré – Sol – Si – Mi: a 5ª corda é Lá.' },
      { p: 'O dedo 3 é o…', opcoes: ['Médio', 'Anelar', 'Mínimo'], certa: 1, explica: '1 indicador, 2 médio, 3 anelar, 4 mínimo.' },
    ],
  },
  {
    id: 'diagrama',
    titulo: 'Como ler um diagrama',
    resumo: 'Entenda o desenho dos acordes.',
    minutos: 5,
    blocos: [
      { t: 'texto', html: '<p>O diagrama é uma foto do braço do violão em pé. As <b>linhas verticais</b> são as cordas (6ª à esquerda, 1ª à direita) e as <b>linhas horizontais</b> são os trastes.</p><ul><li><b>Bolinha com número</b>: onde apertar e com qual dedo.</li><li><b>○</b> acima da corda: toque a corda solta.</li><li><b>✕</b> acima da corda: não toque essa corda.</li><li><b>Faixa</b> atravessando várias cordas: pestana.</li></ul>' },
      { t: 'acordes', ids: ['C', 'Am'] },
      { t: 'dica', html: 'No Dó maior (C), a 6ª corda tem ✕: comece a tocar a partir da 5ª corda.' },
    ],
    exercicios: [
      { p: 'O que o ✕ acima de uma corda significa?', opcoes: ['Tocar solta', 'Não tocar', 'Fazer pestana'], certa: 1, explica: '✕ indica corda que não deve soar.' },
      { p: 'No diagrama, a corda da esquerda é a…', opcoes: ['1ª corda (Mi aguda)', '6ª corda (Mi grave)'], certa: 1, explica: 'A 6ª corda fica à esquerda, como se você olhasse o violão de frente, em pé.' },
      { p: 'Qual o sinal de corda solta?', opcoes: ['○', '✕', '●'], certa: 0, explica: 'O círculo vazio (○) indica corda solta.' },
    ],
  },
  {
    id: 'notas',
    titulo: 'As notas musicais',
    resumo: 'As 12 notas, sustenidos e bemóis.',
    minutos: 7,
    blocos: [
      { t: 'texto', html: '<p>Existem <b>7 notas naturais</b>: Dó, Ré, Mi, Fá, Sol, Lá, Si. Em cifra, usamos letras:</p>' },
      { t: 'notas', titulo: 'Cifras das notas', notas: ['C', 'D', 'E', 'F', 'G', 'A', 'B'] },
      { t: 'texto', html: '<p>Entre a maioria das notas naturais há uma nota intermediária. Ela pode ser chamada de <b>sustenido (♯)</b> — a nota de baixo um pouco mais aguda — ou <b>bemol (♭)</b> — a nota de cima um pouco mais grave. Ex.: <b>C♯ = D♭</b>.</p><p>Somando tudo são <b>12 notas</b>. A distância entre uma nota e a seguinte é <b>meio tom</b> (uma casa no violão). Duas casas = <b>um tom</b>.</p>' },
      { t: 'dica', html: '<b>Mi–Fá</b> e <b>Si–Dó</b> não têm nota no meio: a distância é de meio tom.' },
      { t: 'notas', titulo: 'Escala cromática', notas: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] },
    ],
    exercicios: [
      { p: 'Qual é a cifra de Sol?', opcoes: ['S', 'G', 'D'], certa: 1, explica: 'C Dó, D Ré, E Mi, F Fá, G Sol, A Lá, B Si.' },
      { p: 'Qual nota fica entre Mi e Fá?', opcoes: ['Mi♯', 'Nenhuma', 'Fá♭♭'], certa: 1, explica: 'Entre Mi e Fá a distância já é de meio tom.' },
      { p: 'C♯ é a mesma nota que…', opcoes: ['D♭', 'B♯', 'D♯'], certa: 0, explica: 'Dó sustenido e Ré bemol soam igual.' },
      { p: 'Uma casa no violão equivale a…', opcoes: ['Um tom', 'Meio tom', 'Dois tons'], certa: 1, explica: 'Cada casa sobe meio tom.' },
    ],
  },
  {
    id: 'braco',
    titulo: 'Achando notas no braço',
    resumo: 'Corda solta + casas = nota.',
    minutos: 7,
    blocos: [
      { t: 'texto', html: '<p>Para achar uma nota, parta da <b>corda solta</b> e suba meio tom a cada casa.</p><p>Exemplo na 5ª corda (Lá): casa 1 = A♯, casa 2 = B (Si), casa 3 = <b>C (Dó)</b>. É exatamente onde fica a nota mais grave do acorde de Dó maior.</p>' },
      { t: 'braco', titulo: 'Ver todas as notas Dó no braço', notas: ['C'] },
      { t: 'dica', html: 'Na <b>casa 12</b> as notas se repetem: são as mesmas das cordas soltas, uma oitava acima.' },
      { t: 'texto', html: '<p>Um atalho útil: a nota na <b>casa 5</b> de uma corda é igual à corda solta seguinte (mais fina). A exceção é a <b>3ª corda</b> (Sol): ali a nota igual ao Si está na <b>casa 4</b>.</p>' },
    ],
    exercicios: [
      { p: 'Que nota fica na casa 3 da 6ª corda (Mi)?', opcoes: ['F', 'G', 'A'], certa: 1, explica: 'E → F (1) → F♯ (2) → G (3).' },
      { p: 'Que nota fica na casa 2 da 4ª corda (Ré)?', opcoes: ['E', 'D♯', 'F'], certa: 0, explica: 'D → D♯ (1) → E (2).' },
      { p: 'Na casa 12 de qualquer corda está…', opcoes: ['A mesma nota da corda solta', 'Meio tom acima da solta', 'Uma nota aleatória'], certa: 0, explica: 'Casa 12 = oitava da corda solta.' },
    ],
  },
  {
    id: 'maiores-menores',
    titulo: 'Acordes maiores e menores',
    resumo: 'Do que é feito um acorde.',
    minutos: 8,
    blocos: [
      { t: 'texto', html: '<p>Um acorde simples (tríade) tem <b>3 notas</b>: a <b>fundamental</b> (que dá nome ao acorde), a <b>terça</b> e a <b>quinta</b>.</p><ul><li><b>Maior</b>: terça maior (2 tons acima da fundamental). Som mais aberto, alegre.</li><li><b>Menor</b>: terça menor (1 tom e meio). Som mais fechado, melancólico. Na cifra, ganha um <b>m</b>: Am, Dm, Em.</li></ul>' },
      { t: 'texto', html: '<p>Compare Mi maior e Mi menor: só muda <b>um dedo</b>. O G♯ (terça maior) vira G (terça menor).</p>' },
      { t: 'acordes', ids: ['E', 'Em'] },
      { t: 'texto', html: '<p>O mesmo acontece entre Lá maior e Lá menor:</p>' },
      { t: 'acordes', ids: ['A', 'Am'] },
      { t: 'dica', html: 'Toque o maior e o menor em seguida, ouvindo a diferença. Use o botão ▶ de cada acorde.' },
    ],
    exercicios: [
      { p: 'Quantas notas tem uma tríade?', opcoes: ['2', '3', '4'], certa: 1, explica: 'Fundamental, terça e quinta.' },
      { p: 'O que diferencia o maior do menor?', opcoes: ['A quinta', 'A terça', 'A fundamental'], certa: 1, explica: 'A terça é maior ou menor.' },
      { p: 'Como se escreve Ré menor em cifra?', opcoes: ['D', 'Dm', 'RM'], certa: 1, explica: 'A letra da nota mais um "m".' },
      { p: 'Quais são as notas de Dó maior (C)?', opcoes: ['C – E – G', 'C – D♯ – G', 'C – F – A'], certa: 0, explica: 'Dó, Mi e Sol.' },
    ],
  },
  {
    id: 'pestana',
    titulo: 'Pestana',
    resumo: 'Um dedo prendendo várias cordas.',
    minutos: 6,
    blocos: [
      { t: 'texto', html: '<p>Na <b>pestana</b>, o dedo 1 deita sobre várias cordas na mesma casa, como se fosse um "capotraste". Os outros dedos formam o desenho do acorde.</p><p>O Fá maior (F) é geralmente o primeiro acorde com pestana:</p>' },
      { t: 'acordes', ids: ['F', 'Bm'] },
      { t: 'dica', html: 'Use a lateral do indicador (mais firme), aproxime o dedo do traste e deixe o polegar atrás do braço, mais ou menos na altura do dedo 2. Toque corda por corda para achar a que não soa.' },
      { t: 'texto', html: '<p>A vantagem: o mesmo desenho pode ser <b>arrastado</b> pelo braço. A forma do F na casa 3 vira G; na casa 5, vira A.</p>' },
    ],
    exercicios: [
      { p: 'Qual dedo costuma fazer a pestana?', opcoes: ['1 (indicador)', '3 (anelar)', '4 (mínimo)'], certa: 0, explica: 'O indicador faz a pestana.' },
      { p: 'A forma do F com pestana na casa 3 vira…', opcoes: ['F♯', 'G', 'A'], certa: 1, explica: 'F (casa 1) → F♯ (casa 2) → G (casa 3).' },
      { p: 'Se uma corda não soa na pestana, o que ajuda?', opcoes: ['Aproximar o dedo do traste', 'Apertar no meio da casa', 'Tirar o polegar do braço'], certa: 0, explica: 'Perto do traste o som sai limpo com menos força.' },
    ],
  },
  {
    id: 'campo',
    titulo: 'Campo harmônico maior',
    resumo: 'Os 7 acordes de um tom.',
    minutos: 10,
    blocos: [
      { t: 'texto', html: '<p>O <b>campo harmônico</b> é o conjunto de acordes formados a partir das notas de uma escala. Na escala maior, a sequência de distâncias é sempre:</p><p class="formula">T – T – S – T – T – T – S</p><p>(T = tom, S = semitom/meio tom). Em Dó: C D E F G A B.</p>' },
      { t: 'texto', html: '<p>Montando um acorde em cada nota da escala, o resultado tem sempre o mesmo padrão:</p><p class="formula">I – ii – iii – IV – V – vi – vii°</p><p>Maiúsculo = acorde maior · minúsculo = menor · ° = diminuto.</p>' },
      { t: 'acordes', ids: ['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim'] },
      { t: 'dica', html: '<b>Funções:</b> I, iii e vi trazem repouso (tônica); ii e IV afastam (subdominante); V e vii° criam tensão e pedem a volta ao I (dominante).' },
    ],
    exercicios: [
      { p: 'Qual a fórmula da escala maior?', opcoes: ['T T S T T T S', 'T S T T S T T', 'T T T S T T S'], certa: 0, explica: 'Tom, tom, semitom, tom, tom, tom, semitom.' },
      { p: 'No campo de Dó, qual é o V grau?', opcoes: ['F', 'G', 'Am'], certa: 1, explica: 'C (I) D (ii) E (iii) F (IV) G (V).' },
      { p: 'O vi grau é sempre…', opcoes: ['Maior', 'Menor', 'Diminuto'], certa: 1, explica: 'O vi é o relativo menor: Am em Dó, Em em Sol.' },
      { p: 'No campo de Sol, qual é o IV grau?', opcoes: ['C', 'D', 'Am'], certa: 0, explica: 'G A B C → C é o IV.' },
    ],
  },
  {
    id: 'progressoes',
    titulo: 'Progressões para praticar',
    resumo: 'Sequências comuns e como treinar trocas.',
    minutos: 8,
    blocos: [
      { t: 'texto', html: '<p>Muitas músicas usam poucas combinações de graus. Saber os graus permite tocar a mesma sequência em qualquer tom.</p><p class="formula">I – V – vi – IV</p><p>Em Sol: G – D – Em – C. Em Dó: C – G – Am – F.</p>' },
      { t: 'acordes', ids: ['G', 'D', 'Em', 'C'] },
      { t: 'texto', html: '<p class="formula">ii – V – I</p><p>Em Dó: Dm – G – C. Muito usada para fechar uma frase.</p>' },
      { t: 'acordes', ids: ['Dm', 'G', 'C'] },
      { t: 'dica', html: '<b>Treino de troca:</b> escolha dois acordes e alterne 4 tempos em cada, devagar, por 1 minuto. Procure "dedos-guia" — dedos que ficam no lugar ou só deslizam entre um acorde e outro.' },
    ],
    exercicios: [
      { p: 'I – V – vi – IV em Dó é…', opcoes: ['C – G – Am – F', 'C – F – G – Am', 'C – Dm – Em – F'], certa: 0, explica: 'I=C, V=G, vi=Am, IV=F.' },
      { p: 'ii – V – I em Sol é…', opcoes: ['Am – D – G', 'Em – C – G', 'Bm – D – G'], certa: 0, explica: 'Em Sol: ii=Am, V=D, I=G.' },
      { p: 'Qual a melhor forma de treinar trocas?', opcoes: ['Rápido desde o começo', 'Devagar e constante, aumentando aos poucos', 'Só tocar músicas inteiras'], certa: 1, explica: 'Precisão primeiro, velocidade depois.' },
    ],
  },
];
