/*
 * Meu Violão — conteúdo do caderno.
 *
 * Os acordes seguem a apostila do professor ("Acordes e escalas simples").
 * Não altere as formações sem conferir com o material original.
 *
 * Como ler uma formação:
 *   casas: da 6ª corda (Mi grave) até a 1ª corda (Mi aguda), separadas por espaço.
 *          x = corda não tocada · 0 = corda solta · número = casa
 *   dedos: mesma ordem. 0 = nenhum dedo · 1 indicador · 2 médio · 3 anelar · 4 mínimo
 *   inicio: casa em que o diagrama começa (1 = topo do braço, com a linha grossa)
 */

const NOMES_NOTAS = { C: 'Dó', D: 'Ré', E: 'Mi', F: 'Fá', G: 'Sol', A: 'Lá', B: 'Si' };

const FONTE = 'Apostila "Acordes e escalas simples" (Chorus)';

// f(casas, dedos, inicio) — inicio = casa mostrada no topo do diagrama (como na apostila).
function f(casas, dedos, inicio) {
  const p = (s) => s.trim().split(/\s+/).map((v) => (v === 'x' ? -1 : Number(v)));
  return { casas: p(casas), dedos: p(dedos), inicio: inicio || 1 };
}

/*
 * Formações transcritas da apostila do professor.
 * notas: fundamental, terça e quinta, com a grafia usada na apostila.
 */
const ACORDES = {
  // ---------- Página "Acordes maiores e menores – naturais" ----------
  C:  { tipo: 'maior', notas: ['C', 'E', 'G'],   forma: f('x 3 2 0 1 0', '0 3 2 0 1 0') },
  D:  { tipo: 'maior', notas: ['D', 'F#', 'A'],  forma: f('x x 0 2 3 2', '0 0 0 1 3 2') },
  E:  { tipo: 'maior', notas: ['E', 'G#', 'B'],  forma: f('0 2 2 1 0 0', '0 2 3 1 0 0') },
  F:  { tipo: 'maior', notas: ['F', 'A', 'C'],   forma: f('1 x x 2 1 1', '1 0 0 4 2 3') },
  G:  { tipo: 'maior', notas: ['G', 'B', 'D'],   forma: f('3 2 0 0 0 3', '2 1 0 0 0 4') },
  A:  { tipo: 'maior', notas: ['A', 'C#', 'E'],  forma: f('x 0 2 2 2 0', '0 0 1 2 3 0') },
  B:  { tipo: 'maior', notas: ['B', 'D#', 'F#'], forma: f('x 2 4 4 4 x', '0 1 2 3 4 0') },
  Cm: { tipo: 'menor', notas: ['C', 'Eb', 'G'],  forma: f('x 3 5 5 4 x', '0 1 3 4 2 0', 3) },
  Dm: { tipo: 'menor', notas: ['D', 'F', 'A'],   forma: f('x x 0 2 3 1', '0 0 0 2 3 1') },
  Em: { tipo: 'menor', notas: ['E', 'G', 'B'],   forma: f('0 2 2 0 0 0', '0 2 3 0 0 0') },
  Fm: { tipo: 'menor', notas: ['F', 'Ab', 'C'],  forma: f('1 x x 1 1 1', '1 0 0 2 3 4') },
  Gm: { tipo: 'menor', notas: ['G', 'Bb', 'D'],  forma: f('3 x 0 3 3 3', '1 0 0 2 3 4') },
  Am: { tipo: 'menor', notas: ['A', 'C', 'E'],   forma: f('x 0 2 2 1 0', '0 0 2 3 1 0') },
  Bm: { tipo: 'menor', notas: ['B', 'D', 'F#'],  forma: f('x 2 4 4 3 x', '0 1 3 4 2 0', 2) },

  // ---------- Demais acordes das páginas de campo harmônico ----------
  'F#':  { tipo: 'maior', notas: ['F#', 'A#', 'C#'], forma: f('2 x x 3 2 2', '1 0 0 4 2 3') },
  'A#':  { tipo: 'maior', notas: ['A#', 'C##', 'E#'], forma: f('x 1 3 3 3 x', '0 1 2 3 4 0') },
  'C#m': { tipo: 'menor', notas: ['C#', 'E', 'G#'],  forma: f('x 4 6 6 5 x', '0 1 3 4 2 0', 4) },
  'D#m': { tipo: 'menor', notas: ['D#', 'F#', 'A#'], forma: f('x 6 8 8 7 x', '0 1 3 4 2 0', 6) },
  'F#m': { tipo: 'menor', notas: ['F#', 'A', 'C#'],  forma: f('2 x x 2 2 2', '1 0 0 2 3 4') },
  'G#m': { tipo: 'menor', notas: ['G#', 'B', 'D#'],  forma: f('4 x x 4 4 4', '1 0 0 2 3 4', 4) },
  Bdim:    { tipo: 'dim', notas: ['B', 'D', 'F'],    forma: f('x 2 3 4 3 x', '0 1 2 4 3 0') },
  'C#dim': { tipo: 'dim', notas: ['C#', 'E', 'G'],   forma: f('x 4 5 6 5 x', '0 1 2 4 3 0', 4) },
  'D#dim': { tipo: 'dim', notas: ['D#', 'F#', 'A'],  forma: f('x 6 7 8 7 x', '0 1 2 4 3 0', 6) },
  Edim:    { tipo: 'dim', notas: ['E', 'G', 'Bb'],   forma: f('x 7 8 9 8 0', '0 1 2 4 3 0', 7) },
  Fdim:    { tipo: 'dim', notas: ['F', 'Ab', 'Cb'],  forma: f('1 x x 1 0 1', '1 0 0 2 0 3') },
  'G#dim': { tipo: 'dim', notas: ['G#', 'B', 'D'],   forma: f('4 x x 4 3 4', '2 0 0 3 1 4', 3) },
  'A#dim': { tipo: 'dim', notas: ['A#', 'C#', 'E'],  forma: f('x 1 2 3 2 x', '0 1 2 4 3 0') },
};

const GRUPOS_ACORDES = [
  { titulo: 'Maiores naturais', ids: ['C', 'D', 'E', 'F', 'G', 'A', 'B'] },
  { titulo: 'Menores naturais', ids: ['Cm', 'Dm', 'Em', 'Fm', 'Gm', 'Am', 'Bm'] },
  { titulo: 'Sustenidos dos campos harmônicos', ids: ['F#', 'A#', 'C#m', 'D#m', 'F#m', 'G#m'] },
  { titulo: 'Diminutos (7º grau)', ids: ['Bdim', 'C#dim', 'D#dim', 'Edim', 'Fdim', 'G#dim', 'A#dim'] },
];

/*
 * Campos harmônicos, na ordem e com os desenhos da apostila.
 * Um item pode ser só o nome do acorde (usa a formação principal acima)
 * ou [nome, formação] quando a página do campo traz um desenho diferente.
 */
const G_CAMPO = f('3 2 0 0 3 3', '2 1 0 0 3 4');
const BM_CAMPO = f('x 2 4 4 3 x', '0 1 3 4 2 0');
const CAMPOS = [
  { id: 'C', nome: 'Dó maior', escala: ['C', 'D', 'E', 'F', 'G', 'A', 'B'],
    acordes: ['C', 'Dm', 'Em', 'F', ['G', G_CAMPO], 'Am', 'Bdim'] },
  { id: 'D', nome: 'Ré maior', escala: ['D', 'E', 'F#', 'G', 'A', 'B', 'C#'],
    acordes: ['D', 'Em', 'F#m', ['G', G_CAMPO], 'A', ['Bm', BM_CAMPO], 'C#dim'] },
  { id: 'E', nome: 'Mi maior', escala: ['E', 'F#', 'G#', 'A', 'B', 'C#', 'D#'],
    acordes: ['E', 'F#m', ['G#m', f('4 x x 4 4 4', '1 0 0 2 3 4')], 'A', 'B', 'C#m', 'D#dim'] },
  { id: 'F', nome: 'Fá maior', escala: ['F', 'G', 'A', 'Bb', 'C', 'D', 'E'],
    acordes: ['F', ['Gm', f('3 x x 3 3 3', '1 0 0 2 3 4')], 'Am', 'A#', 'C', 'Dm', 'Edim'],
    obs: 'A apostila escreve o 4º grau como <b>A♯</b>. É o mesmo som de <b>B♭</b> (Si bemol), a grafia mais comum no tom de Fá.' },
  { id: 'G', nome: 'Sol maior', escala: ['G', 'A', 'B', 'C', 'D', 'E', 'F#'],
    acordes: [['G', G_CAMPO], 'Am', ['Bm', BM_CAMPO], 'C', 'D', 'Em', 'Fdim'],
    obs: 'Na apostila o 7º grau aparece como <b>Fdim</b> (F – A♭ – C♭). Pela regra do campo harmônico, o 7º grau de Sol seria <b>F♯dim</b> (F♯ – A – C). Vale confirmar com o professor.' },
  { id: 'A', nome: 'Lá maior', escala: ['A', 'B', 'C#', 'D', 'E', 'F#', 'G#'],
    acordes: ['A', ['Bm', BM_CAMPO], ['C#m', f('x 4 6 6 5 x', '0 1 3 4 2 0', 3)], 'D', 'E', 'F#m', 'G#dim'] },
  { id: 'B', nome: 'Si maior', escala: ['B', 'C#', 'D#', 'E', 'F#', 'G#', 'A#'],
    acordes: ['B', 'C#m', 'D#m', ['E', f('0 2 2 1 x x', '0 2 3 1 0 0')], 'F#', 'G#m', ['A#dim', f('x 1 2 3 2 x', '0 1 2 4 3 0')]] },
];

const GRAUS = [
  { romano: 'I',    nome: 'Tônica',        funcao: 'Tônica',       desc: 'Casa, repouso. Onde a música começa e termina.' },
  { romano: 'ii',   nome: 'Supertônica',   funcao: 'Subdominante', desc: 'Prepara o caminho para o V.' },
  { romano: 'iii',  nome: 'Mediante',      funcao: 'Tônica',       desc: 'Cor suave, pode substituir o I.' },
  { romano: 'IV',   nome: 'Subdominante',  funcao: 'Subdominante', desc: 'Afasta da casa, sensação de elevação.' },
  { romano: 'V',    nome: 'Dominante',     funcao: 'Dominante',    desc: 'Tensão que pede para voltar ao I.' },
  { romano: 'vi',   nome: 'Relativa menor', funcao: 'Tônica',      desc: 'Momento emotivo, intimista.' },
  { romano: 'vii°', nome: 'Sensível',      funcao: 'Dominante',    desc: 'Tensão forte, pouco usada sozinha.' },
];

const PROGRESSOES = [
  { nome: 'A fórmula dos louvores', graus: [0, 4, 5, 3], desc: 'A progressão mais usada na música cristã atual.' },
  { nome: 'Clássica', graus: [0, 3, 4, 0], desc: 'Hinos e corinhos tradicionais.' },
  { nome: 'Adoração intimista', graus: [5, 3, 0, 4], desc: 'Começa no menor; boa para momentos de oração.' },
  { nome: 'Cadência', graus: [1, 4, 0], desc: 'Prepara a volta para casa.' },
];

/*
 * Aulas. Blocos possíveis:
 *   { t: 'texto', html }            parágrafos
 *   { t: 'dica', html }             destaque
 *   { t: 'acordes', ids: [...] }    diagramas
 *   { t: 'campo', id, graus? }      acordes de um campo, com o desenho da apostila
 *   { t: 'notas', notas: [...] }    sequência de notas em destaque
 *   { t: 'braco', notas: [...], titulo }  botão para ver no braço
 *   { t: 'capo', casa, legenda }    braço com o capotraste
 *   { t: 'capoex', forma, casa }    desenho da apostila + braço com capo + acorde que soa
 *   { t: 'capolista', itens }       exemplos [desenho, casa]
 *   { t: 'capoprog', campo, graus, casa }  progressão transposta pelo capo
 *   { t: 'link', rota, titulo }     botão para outra tela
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
    resumo: 'Entenda o desenho dos acordes da apostila.',
    minutos: 5,
    blocos: [
      { t: 'texto', html: '<p>O diagrama é uma foto do braço do violão em pé. As <b>linhas verticais</b> são as cordas (6ª à esquerda, 1ª à direita) e as <b>linhas horizontais</b> são os trastes.</p><ul><li><b>Bolinha com número</b>: onde apertar e com qual dedo.</li><li><b>⊙</b> (bolinha com ponto): a <b>fundamental</b>, a nota que dá nome ao acorde.</li><li><b>○</b> acima da corda: toque a corda solta.</li><li><b>✕</b> acima da corda: não toque essa corda.</li><li>Embaixo de cada corda aparece a <b>nota</b> que ela faz no acorde.</li></ul>' },
      { t: 'acordes', ids: ['C', 'Am'] },
      { t: 'texto', html: '<p>Quando o acorde fica mais para o meio do braço, aparece um <b>número ao lado</b> da primeira casa do desenho. Ele indica em qual casa o diagrama começa.</p>' },
      { t: 'acordes', ids: ['Cm', 'Bm'] },
      { t: 'dica', html: 'No Dó maior (C), a 6ª corda tem ✕: comece a tocar a partir da 5ª corda, onde está a fundamental ⊙.' },
    ],
    exercicios: [
      { p: 'O que o ✕ acima de uma corda significa?', opcoes: ['Tocar solta', 'Não tocar', 'Fundamental'], certa: 1, explica: '✕ indica corda que não deve soar.' },
      { p: 'O que o símbolo ⊙ indica?', opcoes: ['Corda solta', 'A fundamental do acorde', 'Dedo mínimo'], certa: 1, explica: 'O ⊙ marca a nota que dá nome ao acorde.' },
      { p: 'No diagrama do Cm aparece o número 3 ao lado. Isso quer dizer…', opcoes: ['Use o dedo 3', 'O desenho começa na casa 3', 'Toque 3 cordas'], certa: 1, explica: 'O número lateral mostra a casa onde o desenho começa.' },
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
    id: 'fundamental',
    titulo: 'A fundamental no baixo',
    resumo: 'Por que algumas cordas não são tocadas.',
    minutos: 6,
    blocos: [
      { t: 'texto', html: '<p>Nos acordes da apostila, a nota <b>mais grave</b> tocada é quase sempre a <b>fundamental</b> (⊙). É ela que dá o "chão" do acorde.</p><p>Por isso algumas cordas levam ✕: se fossem tocadas, a nota mais grave seria outra e o acorde soaria diferente.</p>' },
      { t: 'acordes', ids: ['C', 'D', 'F'] },
      { t: 'texto', html: '<p>Veja o <b>Fá (F)</b>: em vez da pestana, a apostila usa a fundamental na 6ª corda e abafa a 5ª e a 4ª. Fica mais fácil para quem está começando, e o som continua sendo de Fá maior.</p><p>O mesmo desenho, mudando a casa, serve para outros acordes, como o <b>F♯</b>:</p>' },
      { t: 'acordes', ids: ['F', 'F#'] },
      { t: 'dica', html: 'Para abafar uma corda com ✕, encoste de leve a ponta de um dedo que já está apertando outra corda, ou o polegar na 6ª corda. Toque devagar, corda por corda, conferindo.' },
    ],
    exercicios: [
      { p: 'Nos acordes da apostila, a nota mais grave costuma ser…', opcoes: ['A terça', 'A fundamental', 'A quinta'], certa: 1, explica: 'A fundamental (⊙) fica no baixo.' },
      { p: 'No acorde de Ré (D), qual é a corda mais grave tocada?', opcoes: ['6ª corda', '5ª corda', '4ª corda (Ré solta)'], certa: 2, explica: '6ª e 5ª têm ✕; o baixo é a 4ª corda solta, Ré.' },
      { p: 'O F da apostila usa pestana?', opcoes: ['Sim, em todas as cordas', 'Não: 6ª corda + três cordas agudas'], certa: 1, explica: 'F: 1 x x 2 1 1, sem pestana.' },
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
      { t: 'campo', id: 'C' },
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
      { t: 'texto', html: '<p>Muitos louvores usam poucas combinações de graus. Saber os graus permite tocar a mesma sequência em qualquer tom.</p><p class="formula">I – V – vi – IV</p><p>Em Sol: G – D – Em – C. Em Dó: C – G – Am – F.</p>' },
      { t: 'campo', id: 'G', graus: [0, 4, 5, 3] },
      { t: 'texto', html: '<p class="formula">ii – V – I</p><p>Em Dó: Dm – G – C. Muito usada para fechar uma frase.</p>' },
      { t: 'campo', id: 'C', graus: [1, 4, 0] },
      { t: 'dica', html: '<b>Treino de troca:</b> escolha dois acordes e alterne 4 tempos em cada, devagar, por 1 minuto. Procure "dedos-guia" — dedos que ficam no lugar ou só deslizam entre um acorde e outro.' },
    ],
    exercicios: [
      { p: 'I – V – vi – IV em Dó é…', opcoes: ['C – G – Am – F', 'C – F – G – Am', 'C – Dm – Em – F'], certa: 0, explica: 'I=C, V=G, vi=Am, IV=F.' },
      { p: 'ii – V – I em Sol é…', opcoes: ['Am – D – G', 'Em – C – G', 'Bm – D – G'], certa: 0, explica: 'Em Sol: ii=Am, V=D, I=G.' },
      { p: 'Qual a melhor forma de treinar trocas?', opcoes: ['Rápido desde o começo', 'Devagar e constante, aumentando aos poucos', 'Só tocar músicas inteiras'], certa: 1, explica: 'Precisão primeiro, velocidade depois.' },
    ],
  },
  {
    id: 'capo-o-que',
    titulo: 'O que é o capotraste',
    resumo: 'Para que serve e como colocar no braço.',
    minutos: 6,
    blocos: [
      { t: 'texto', html: '<p>O <b>capotraste</b> (ou só <b>capo</b>) é uma braçadeira que prende <b>todas as cordas</b> numa mesma casa.</p><p>Com ele no braço, é como se o violão ficasse <b>mais curto</b>: o capo passa a ser o novo começo do braço, no lugar da peça onde as cordas se apoiam lá em cima.</p>' },
      { t: 'capo', casa: 2, legenda: 'Capo na casa 2: as cordas soltas agora começam aqui.' },
      { t: 'texto', html: '<p><b>Para que serve:</b></p><ul><li>Deixar a música <b>mais aguda</b>, no tom que fica bom para a voz.</li><li>Tocar num tom difícil usando <b>desenhos fáceis</b> (C, G, D, Em…).</li><li>Deixar o som <b>mais brilhante</b>.</li></ul>' },
      { t: 'texto', html: '<p><b>Como colocar:</b> encaixe o capo <b>logo atrás do traste</b> (a barrinha de metal), do lado da cabeça do violão, bem reto. Aperte o suficiente para as cordas soarem limpas, sem exagerar. Depois, confira a afinação.</p>' },
      { t: 'dica', html: '<b>Cada casa = meio tom</b> (um semitom). Capo na casa 1 sobe tudo meio tom; na casa 2, um tom; na casa 12, uma oitava (as mesmas notas, mais agudas).' },
      { t: 'notas', titulo: 'Cordas soltas com capo na casa 2 (6ª à 1ª)', notas: ['F#', 'B', 'E', 'A', 'C#', 'F#'] },
    ],
    exercicios: [
      { p: 'O que o capotraste faz?', opcoes: ['Prende todas as cordas numa casa', 'Afina o violão', 'Abafa as cordas'], certa: 0, explica: 'Ele funciona como um novo começo do braço.' },
      { p: 'Cada casa que o capo sobe eleva o som em…', opcoes: ['Um tom', 'Meio tom (semitom)', 'Uma oitava'], certa: 1, explica: 'Uma casa = um semitom.' },
      { p: 'Onde o capo deve ficar?', opcoes: ['No meio da casa', 'Logo atrás do traste', 'Em cima do traste'], certa: 1, explica: 'Perto do traste as cordas soam limpas, como quando você aperta com o dedo.' },
    ],
  },
  {
    id: 'capo-como',
    titulo: 'Desenho × som',
    resumo: 'O acorde que você toca e o acorde que soa.',
    minutos: 7,
    blocos: [
      { t: 'texto', html: '<p>Com o capo, cada acorde tem <b>dois nomes</b>:</p><ul><li><b>Acorde tocado (desenho):</b> a forma que os dedos fazem. É o desenho da apostila, contando as casas <b>a partir do capo</b>.</li><li><b>Acorde soado:</b> o som que realmente sai do violão.</li></ul><p>Os dedos fazem o desenho de sempre. Quem muda o som é o capo.</p>' },
      { t: 'capoex', forma: 'C', casa: 2 },
      { t: 'texto', html: '<p><b>A regra:</b> a partir do nome do desenho, ande <b>uma nota da escala cromática para cada casa</b> do capo.</p><p>C → C♯ (casa 1) → <b>D (casa 2)</b>.</p>' },
      { t: 'notas', titulo: 'Escala cromática (cada passo = 1 casa)', notas: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] },
      { t: 'texto', html: '<p>O <b>tipo do acorde não muda</b>: maior continua maior e menor continua menor.</p>' },
      { t: 'capoex', forma: 'Em', casa: 2 },
      { t: 'dica', html: 'Lembre que <b>E → F</b> e <b>B → C</b> são só meio tom (uma casa). Por isso <b>E com capo na casa 1 = F</b>.' },
    ],
    exercicios: [
      { p: 'Com o capo, o "desenho" do acorde é…', opcoes: ['O som que sai do violão', 'A forma que os dedos fazem', 'A casa do capo'], certa: 1, explica: 'O desenho é a forma dos dedos; o som real é o acorde soado.' },
      { p: 'Desenho de C com capo na casa 2 soa…', opcoes: ['C♯', 'D', 'E'], certa: 1, explica: 'C → C♯ → D: duas casas.' },
      { p: 'Desenho de Am com capo na casa 3 soa…', opcoes: ['C', 'Cm', 'B♭m'], certa: 1, explica: 'A → A♯ → B → C, e menor continua menor: Cm.' },
      { p: 'Desenho de E com capo na casa 1 soa…', opcoes: ['E♯', 'F', 'F♯'], certa: 1, explica: 'Entre Mi e Fá há só meio tom.' },
    ],
  },
  {
    id: 'capo-pratica',
    titulo: 'Capotraste na prática',
    resumo: 'Transpor uma música inteira.',
    minutos: 8,
    blocos: [
      { t: 'texto', html: '<p>Alguns exemplos para fixar. Toque em um deles para abrir no simulador.</p>' },
      { t: 'capolista', itens: [['C', 2], ['G', 2], ['E', 1], ['Am', 3], ['D', 2], ['G', 5]] },
      { t: 'texto', html: '<p><b>Transpor uma música:</b> com o capo, <b>todos os acordes sobem a mesma quantidade</b>. Veja um louvor em Sol com capo na casa 2:</p>' },
      { t: 'capoprog', campo: 'G', graus: [0, 4, 5, 3], casa: 2 },
      { t: 'texto', html: '<p>Você toca os desenhos de <b>Sol maior</b>, e a música soa em <b>Lá maior</b>. Essa é a <b>tonalidade resultante</b>.</p><p><b>Caminho inverso:</b> a música está em Lá e você quer usar os desenhos de Sol? Conte as casas de G até A: G → G♯ → A = <b>capo na casa 2</b>.</p>' },
      { t: 'dica', html: 'Para cantar mais alto, suba o capo; para cantar mais baixo, desça o capo (ou tire). Teste com a voz antes de decidir.' },
      { t: 'link', rota: '#/capo', titulo: 'Abrir o simulador de capotraste' },
    ],
    exercicios: [
      { p: 'Desenhos de G – D – Em – C com capo na casa 2 soam…', opcoes: ['A – E – F♯m – D', 'A – D – Em – C', 'G♯ – D♯ – Fm – C♯'], certa: 0, explica: 'Cada acorde sobe dois semitons.' },
      { p: 'A música está em D e você quer usar desenhos de C. Capo em qual casa?', opcoes: ['Casa 1', 'Casa 2', 'Casa 3'], certa: 1, explica: 'C → C♯ → D: casa 2.' },
      { p: 'Desenho de G com capo na casa 5 soa…', opcoes: ['B', 'C', 'D'], certa: 1, explica: 'G → G♯ → A → A♯ → B → C.' },
    ],
  },
];

/*
 * Módulos de estudo: agrupam as aulas por assunto.
 * treino: para onde leva o botão "Pratique agora" no fim de cada aula do módulo.
 */
const MODULOS = [
  { id: 'fundamentos', titulo: 'Fundamentos', desc: 'O violão, os diagramas e as notas no braço.',
    aulas: ['conhecendo', 'diagrama', 'notas', 'braco'],
    treino: { rota: '#/braco?modo=desafio', titulo: 'Desafio das notas no braço' } },
  { id: 'acordes', titulo: 'Acordes', desc: 'Maiores, menores e a fundamental no baixo.',
    aulas: ['maiores-menores', 'fundamental'],
    treino: { rota: '#/treino/acorde', titulo: 'Treino: qual é este acorde?' } },
  { id: 'campo', titulo: 'Campo harmônico', desc: 'Os sete graus e as progressões dos louvores.',
    aulas: ['campo', 'progressoes'],
    treino: { rota: '#/treino/grau', titulo: 'Treino: qual é o grau?' } },
  { id: 'capo', titulo: 'Capotraste e Transposição', desc: 'Acorde tocado × acorde soado, com simulador.',
    aulas: ['capo-o-que', 'capo-como', 'capo-pratica'],
    treino: { rota: '#/treino/capo', titulo: 'Treino: qual acorde soa com o capo?' } },
];
