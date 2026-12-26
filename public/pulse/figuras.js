// Figuras anatômicas do app. Cada uma mora em figuras/<nome>.js e só é baixada quando aparece.
// Modo de usar: DESIGN-PULSE.md. Cores e movimento: pulse.css. 'supino-barra' é imagem (img/supino.webp), as demais são vetoriais e animadas.
const FIG = {
  'extensao-joelho': { vb: '110 55 308 313.5', q: 16, p: 15, d: 1.35, m: 'Quadríceps' },
  'leg-press': { vb: '66 49.5 440 319', q: 16, p: 15, d: 1.35, m: 'Quadríceps e glúteos' },
  'hack': { vb: '66 22 368.5 346.5', q: 16, p: 15, d: 1.35, m: 'Quadríceps e glúteos' },
  'mesa-flexora': { vb: '110 126.5 341 242', q: 16, p: 15, d: 1.35, m: 'Posteriores da coxa' },
  'cadeira-flexora': { vb: '110 49.5 313.5 319', q: 16, p: 15, d: 1.35, m: 'Posteriores da coxa' },
  'aducao': { vb: '126.5 22 297 346.5', q: 16, p: 15, d: 1.35, m: 'Adutores' },
  'panturrilha': { vb: '132 71.5 319 297', q: 16, p: 15, d: 1.35, m: 'Panturrilhas (sóleo)' },
  'correr': { vb: '82.5 11 385 374', q: 20, p: 4, d: 0.8, ciclo: 1, m: 'Pernas e glúteos' },
  'esteira': { vb: '60.5 0 396 385', q: 20, p: 4, d: 0.8, ciclo: 1, m: 'Pernas e glúteos' },
  'caminhada': { vb: '82.5 11 385 374', q: 20, p: 4, d: 1.15, ciclo: 1, m: 'Pernas e glúteos' },
  'trilha': { vb: '82.5 11 385 390.5', q: 20, p: 4, d: 1.3, ciclo: 1, m: 'Glúteos e pernas' },
  'bicicleta': { vb: '82.5 16.5 385 368.5', q: 20, p: 4, d: 1.1, ciclo: 1, m: 'Quadríceps e glúteos' },
  'escada': { vb: '104.5 0 346.5 368.5', q: 20, p: 4, d: 1.5, ciclo: 1, m: 'Glúteos e quadríceps' },
  'eliptico': { vb: '115.5 5.5 335.5 363', q: 20, p: 2, d: 1.5, ciclo: 1, m: 'Glúteos e quadríceps' },
  'natacao': { vb: '66 148.5 423.5 203.5', q: 20, p: 17, d: 2.2, ciclo: 1, m: 'Dorsal e ombros' },
  'supino-barra': { vb: '0 0 1000 894', q: 1, p: 0, d: 1, m: 'Peitoral', img: 'img/supino.webp', luz: 'M546 400C575 394 605 394 630 405C655 416 668 432 674 447C660 458 640 452 620 441C595 428 565 418 546 400Z' },
  'crucifixo': { vb: '115.5 0 319 368.5', q: 16, p: 15, d: 1.35, m: 'Peitoral' },
  'supino': { vb: '66 33 308 335.5', q: 16, p: 15, d: 1.35, m: 'Peitoral' },
  'crossover': { vb: '33 5.5 484 363', q: 16, p: 15, d: 1.35, m: 'Peitoral' },
  'desenvolvimento': { vb: '110 16.5 330 352', q: 16, p: 15, d: 1.35, m: 'Ombros' },
  'elevacao-lateral': { vb: '115.5 0 319 368.5', q: 16, p: 15, d: 1.35, m: 'Ombros' },
  'triceps-polia': { vb: '143 0 335.5 368.5', q: 16, p: 15, d: 1.35, m: 'Tríceps' },
  'triceps-frances': { vb: '38.5 -5.5 335.5 374', q: 16, p: 15, d: 1.35, m: 'Tríceps' },
  'puxada': { vb: '126.5 0 335.5 368.5', q: 16, p: 15, d: 1.35, m: 'Dorsal' },
  'puxada-aberta': { vb: '115.5 16.5 319 352', q: 16, p: 15, d: 1.35, m: 'Dorsal' },
  'serrote': { vb: '115.5 82.5 324.5 286', q: 16, p: 15, d: 1.35, m: 'Dorsal' },
  'remada': { vb: '115.5 55 313.5 313.5', q: 16, p: 15, d: 1.35, m: 'Meio das costas' },
  'rosca': { vb: '143 5.5 330 363', q: 16, p: 15, d: 1.35, m: 'Bíceps' },
  'prancha': { vb: '77 198 401.5 170.5', q: 10, p: 9, d: 2, m: 'Abdômen' },
  'agachamento': { vb: '115.5 0 297 368.5', q: 16, p: 15, d: 1.35, m: 'Quadríceps e glúteos' },
  'abducao': { vb: '126.5 22 297 346.5', q: 16, p: 15, d: 1.35, m: 'Abdutores' },
  'generica': { vb: '137.5 0 275 368.5', q: 10, p: 9, d: 1.8, m: '' },
  'comemorar': { vb: '126.5 -49.5 297 418', q: 16, p: 15, d: 0.34, m: '' }
};
export const NOMES = Object.keys(FIG);

const prontas = {}, pedidas = {}, falhas = new Set();
const abre = (s) => s.replaceAll('@', "<path class='").replaceAll('~', "' d='").replaceAll('^', "'/>");
const montar = ([filme, ...pecas]) => abre(filme.replace(/#(\d+);/g, (_, i) => pecas[i]));

const endereco = (nome) => new URL(FIG[nome].img, import.meta.url).href;
function falhar(nome) {
  falhas.add(nome);
  for (const el of document.querySelectorAll(`svg[data-fig="${nome}"]`)) el.classList.add('figura--falhou');
  document.dispatchEvent(new CustomEvent('figura-falhou', { detail: nome }));
}

/** Baixa a figura (uma vez só) e preenche as que já estão na tela. Nunca rejeita. */
export function carregar(nome) {
  if (!FIG[nome]) return Promise.resolve(false);
  if (FIG[nome].img) {
    return pedidas[nome] ??= new Promise((ok) => {
      const i = new Image();
      i.onload = () => ok(true);
      i.onerror = () => { falhar(nome); ok(false); };
      i.src = endereco(nome);
    });
  }
  return pedidas[nome] ??= import(`./figuras/${nome}.js`).then((m) => {
    prontas[nome] = montar(m.default);
    for (const el of document.querySelectorAll(`svg[data-fig="${nome}"]`)) if (!el.firstElementChild) el.innerHTML = miolo(nome);
    return true;
  }).catch(() => {
    falhar(nome);
    return false;
  });
}
const miolo = (nome) => {
  const [x, y, w, h] = FIG[nome].vb.split(' ');
  return `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${FIG[nome].vb}">${prontas[nome]}</svg>`;
};

/** Devolve o <svg> como texto. estado: 'anda' | 'pausada' | 'parada'. Nome desconhecido ou que falhou: ''. */
export function figura(nome, { estado = 'anda', classe = '' } = {}) {
  const f = FIG[nome];
  if (!f || falhas.has(nome)) return '';
  if (f.img) {
    carregar(nome);
    return `<svg class="figura figura--foto figura--${estado}${classe && ' ' + classe}" data-fig="${nome}" viewBox="${f.vb}" aria-hidden="true" focusable="false"><image href="${endereco(nome)}" width="1000" height="894"/><path class="figura-luz" d="${f.luz}"/></svg>`;
  }
  if (!prontas[nome]) carregar(nome);
  return `<svg class="figura figura--${estado}${f.ciclo ? ' figura--ciclo' : ''}${classe && ' ' + classe}" data-fig="${nome}" viewBox="${f.vb}" style="--q:${f.q};--p:${f.p};--d:${f.d}s" aria-hidden="true" focusable="false">${prontas[nome] ? miolo(nome) : ''}</svg>`;
}

const limpo = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// A primeira que combinar vale. Com 'livre', a figura mostra máquina ou cabo e não serve para halter, barra ou peso do corpo.
const REGRAS = [
  [/natacao|\bnadar\b|\bnado\b|\bcrawl\b/, 'natacao'],
  [/eliptic|transport\b/, 'eliptico'],
  [/combinad|circuito|alongamento|mobilidade/, 'generica'],
  [/prancha|plank/, 'prancha'],
  [/esteira/, 'esteira'],
  [/bicicleta|\bbike\b|spinning|pedal|ciclismo|ergometrica/, 'bicicleta'],
  [/escada|stair/, 'escada'],
  [/trilha|hiking|\bhike\b|\bhaiku\b|montanha/, 'trilha'],
  [/\bcorrida|\bcorrer|\bcooper\b|\btrote/, 'correr'],
  [/caminhada|caminhar|\bandar\b/, 'caminhada'],
  [/\badu(cao|tor)/, 'aducao', 'livre'],
  [/\babdu(cao|tor)/, 'abducao', 'livre'],
  [/panturrilha|gemeos|soleo/, 'panturrilha', 'livre', /sentad|soleo|banco/],
  [/leg ?press/, 'leg-press'],
  [/\bhack\b/, 'hack', 'livre'],
  [/afundo|avanco|bulgaro|passada|sumo|frontal/, 'generica'],
  [/agachamento|squat/, 'agachamento', 'maquina'],
  [/(mesa|deitad).*flex|flex.*(mesa|deitad)/, 'mesa-flexora', 'livre'],
  [/cadeira flex|flexora|flexao de (joelho|perna)/, 'cadeira-flexora', 'livre'],
  [/extensora|extensao de (joelho|perna)/, 'extensao-joelho', 'livre'],
  [/triceps.*(frances|testa|acima)|frances/, 'triceps-frances', 'livre', /frances|acima/],
  [/triceps.*(polia|cabo|corda|barra w|pulley|pushdown)/, 'triceps-polia', 'livre'],
  [/triceps|mergulho|paralela/, 'generica'],
  [/invers|posterior/, 'generica'],
  [/cross ?over/, 'crossover', 'livre'],
  [/crucifixo|voador|peck ?deck|\bfly\b/, 'crucifixo', 'livre'],
  [/desenvolvimento|militar|shoulder press/, 'desenvolvimento', 'livre'],
  [/supino/, 'supino', 'livre'],
  [/elevacao lateral|elevacoes laterais/, 'elevacao-lateral'],
  [/serrote|remada unilateral/, 'serrote'],
  [/remada alta/, 'generica'],
  [/puxada.*(abert|articulad)|barra fixa/, 'puxada-aberta', 'livre'],
  [/puxada|pull ?down|pulley/, 'puxada', 'livre'],
  [/remada/, 'remada', 'livre'],
  [/rosca|biceps/, 'rosca', 'livre', /^(?!.*(scott|punho|inversa|femoral)).*/]
];
const LIVRES = ['halter', 'barra', 'corpo', 'tempo'];

/** De nome e tipo para figura e músculos. Sem certeza, devolve a figura genérica, sem músculo aceso e sem texto. */
export function figuraDoExercicio(nome, tipo) {
  const s = limpo(nome), r = REGRAS.find(([re]) => re.test(s));
  let f = r?.[1] ?? 'generica';
  // Supino reto com barra livre: é a cena da referência.
  if (r?.[1] === 'supino' && tipo === 'barra' && !/inclinad|declinad|fechad|halter|maquina|articulad|smith/.test(s)) f = 'supino-barra';
  else if (r?.[2] === 'livre' && LIVRES.includes(tipo)) f = 'generica';
  if (r?.[2] === 'maquina' && tipo && tipo !== 'barra') f = 'generica';
  if (r?.[3] && !r[3].test(s)) f = 'generica';
  return { figura: falhas.has(f) ? '' : f, musculos: FIG[f].m };
}
export const musculosDoExercicio = (nome, tipo) => figuraDoExercicio(nome, tipo).musculos;

/** Anilhas que saltam uma vez, para recorde e fim de treino. Texto de HTML; o pai precisa de position: relative. */
export const festa = () => `<span class="festa" aria-hidden="true">${[-96, -70, -46, -24, -8, 12, 30, 52, 74, 100].map((x, i) => `<i style="--x:${x}px;--y:${-70 - (i * 37) % 60}px;--g:${(i % 2 ? 1 : -1) * (120 + i * 30)}deg;--t:${(i * 7 % 5) * 30}ms" class="festa-${i % 5}"></i>`).join('')}</span>`;
