// Biblioteca de exercícios. Pura, sem DOM e sem dependências (dados.js e analise.js importam daqui).
//
//   BIBLIOTECA  -> [{id, nome, apelidos, grupo, primarios, secundarios, equipamento, tipo, figura, instrucoes}]
//   buscar(texto, {grupo, equipamento, proprios}) -> itens em ordem de relevância (texto vazio = todos, em ordem alfabética)
//   acharPorNome(nome, proprios) / acharPorId(id, proprios) -> item | null
//   musculosDoExercicio(ex, proprios) -> {primarios, secundarios, inferido}
//
// Músculos são uma referência geral de treino, não uma medição. `figura` é o nome de uma ilustração de figuras.js,
// só quando ela mostra mesmo o movimento; senão, null.

export const GRUPOS = Object.freeze({
  peito: 'Peito', costas: 'Costas', ombros: 'Ombros', biceps: 'Bíceps', triceps: 'Tríceps', antebracos: 'Antebraços', abdomen: 'Abdômen',
  quadriceps: 'Quadríceps', posteriores: 'Posteriores de coxa', gluteos: 'Glúteos', panturrilhas: 'Panturrilhas', adutores: 'Adutores',
  trapezio: 'Trapézio', lombar: 'Lombar',
});
export const CHAVES_GRUPOS = Object.freeze(Object.keys(GRUPOS));
export const EQUIPAMENTOS = Object.freeze({
  barra: 'Barra', halter: 'Halteres', maquina: 'Máquina', polia: 'Polia', corpo: 'Peso do corpo', kettlebell: 'Kettlebell', elastico: 'Elástico', cardio: 'Aparelho de cardio',
});

// id | nome | primários (o primeiro é o grupo) | secundários | equipamento | tipo de carga | figura | apelidos ; separados por vírgula
// e, na linha seguinte, as instruções separadas por " / ".
const TEXTO = `
supino-reto-barra|Supino Reto com Barra|peito|triceps,ombros|barra|barra||supino reto,supino com barra,bench press
Deite com os pés firmes no chão e as escápulas juntas. / Desça a barra até a linha do meio do peito, com controle. / Empurre até estender os braços, sem tirar o quadril do banco. / Use um ajudante ou os apoios de segurança quando a carga for alta.
supino-inclinado-barra|Supino Inclinado com Barra|peito|ombros,triceps|barra|barra||supino inclinado
Ajuste o banco entre 30 e 45 graus. / Desça a barra até a parte de cima do peito. / Suba na vertical, mantendo os punhos retos.
supino-declinado-barra|Supino Declinado com Barra|peito|triceps,ombros|barra|barra||supino declinado
Prenda bem os pés no apoio do banco. / Desça a barra até a parte de baixo do peito. / Suba estendendo os braços, sem quicar a barra no corpo.
supino-reto-halteres|Supino Reto com Halteres|peito|triceps,ombros|halter|halter||supino com halteres
Comece com os halteres na linha do peito e os pés no chão. / Empurre para cima aproximando os halteres, sem batê-los. / Desça devagar até sentir o peito alongar sem desconforto.
supino-inclinado-halteres|Supino Inclinado com Halteres|peito|ombros,triceps|halter|halter||
Ajuste o banco entre 30 e 45 graus e apoie bem as costas. / Empurre os halteres para cima na linha dos ombros. / Desça com controle até a altura do peito.
supino-maquina-reto|Supino Máquina Reto|peito|triceps,ombros|maquina|maquina|supino|supino maquina,supino sentado,chest press
Ajuste o banco para as pegadas ficarem na altura do meio do peito. / Empurre sem descolar as costas do encosto. / Volte devagar, sem deixar os pesos baterem.
supino-maquina-inclinado|Supino Máquina Inclinado (Pegada Pronada)|peito|ombros,triceps|maquina|maquina|supino|supino inclinado maquina
Ajuste o banco para as pegadas ficarem na altura da parte de cima do peito. / Segure com as palmas para baixo e os punhos retos. / Empurre para a frente e para cima sem encolher os ombros. / Volte devagar, sem soltar o peso.
supino-articulado|Supino Articulado|peito|triceps,ombros|maquina|anilhas|supino|supino hammer
Coloque a mesma carga dos dois lados. / Apoie as costas e mantenha as escápulas juntas. / Empurre os dois braços por igual e volte com controle.
crucifixo-maquina|Crucifixo Máquina|peito|ombros|maquina|maquina|crucifixo|voador,peck deck,fly maquina,crucifixo na maquina
Ajuste o banco para as mãos ficarem na altura do peito. / Feche os braços à frente com os cotovelos levemente dobrados. / Pare um instante com as mãos próximas. / Abra devagar até sentir o peito alongar.
crucifixo-halteres|Crucifixo Reto com Halteres|peito|ombros|halter|halter||crucifixo com halteres,crucifixo reto
Deite com os halteres acima do peito e os cotovelos levemente dobrados. / Abra os braços em arco até a linha do peito. / Volte pelo mesmo caminho, sem estender os cotovelos.
crucifixo-inclinado-halteres|Crucifixo Inclinado com Halteres|peito|ombros|halter|halter||crucifixo inclinado
Use o banco entre 30 e 45 graus. / Abra os braços em arco, com os cotovelos levemente dobrados. / Suba juntando os halteres acima do peito.
crossover-polia-alta|Crossover Polia Alta|peito|ombros|polia|maquina|crossover|crossover,cross over,crucifixo na polia
Prenda as polias no alto e dê um passo à frente. / Incline um pouco o tronco e mantenha os cotovelos levemente dobrados. / Traga as mãos para baixo e para a frente até quase se tocarem. / Volte devagar, sem deixar os ombros irem para trás.
crossover-polia-baixa|Crossover Polia Baixa|peito|ombros|polia|maquina||
Prenda as polias embaixo e dê um passo à frente. / Suba as mãos em arco até a altura do peito, com os cotovelos levemente dobrados. / Desça devagar, controlando os cabos.
flexao-de-bracos|Flexão de Braços|peito|triceps,ombros,abdomen|corpo|corpo||flexao,flexao de braco,push up,apoio
Apoie as mãos um pouco além da largura dos ombros. / Mantenha o corpo reto da cabeça aos pés. / Desça o peito perto do chão e empurre de volta. / Se precisar, apoie os joelhos ou use uma superfície mais alta.
mergulho-paralelas|Mergulho nas Paralelas|peito,triceps|ombros|corpo|corpo||paralelas,paralela,dips
Suba nas barras com os braços estendidos. / Incline um pouco o tronco e desça até os cotovelos ficarem perto de 90 graus. / Empurre até em cima sem balançar. / Pare antes se sentir desconforto na frente do ombro.
pullover-halter|Pullover com Halter|peito,costas|triceps|halter|halter||pullover
Deite no banco segurando um halter acima do peito. / Leve o halter para trás da cabeça com os cotovelos levemente dobrados. / Volte até a linha do peito sem arquear a lombar.
puxada-neutra-triangulo|Puxada Neutra Triângulo|costas|biceps,antebracos|polia|maquina|puxada|puxada triangulo,puxada neutra,puxada com triangulo
Ajuste o apoio firme sobre as coxas. / Puxe o triângulo até a parte de cima do peito, levando os cotovelos para baixo. / Mantenha o peito aberto e o tronco quase parado. / Suba devagar até alongar as costas.
puxada-articulada-aberta|Puxada Articulada Aberta|costas|biceps,antebracos|maquina|anilhas|puxada-aberta|puxada articulada,puxada aberta articulada
Coloque a mesma carga dos dois lados e prenda as coxas no apoio. / Segure aberto, com as palmas para a frente. / Puxe levando os cotovelos para baixo e para os lados. / Volte devagar até estender os braços.
puxada-frontal-aberta|Puxada Frontal Aberta|costas|biceps,antebracos|polia|maquina|puxada-aberta|puxada frontal,puxada aberta,pulley frente,puxada alta,lat pulldown
Segure a barra além da largura dos ombros. / Puxe até a parte de cima do peito, sem jogar o tronco para trás. / Suba com controle até estender os braços.
puxada-supinada|Puxada Supinada|costas|biceps,antebracos|polia|maquina|puxada|puxada pegada supinada,puxada inversa
Segure a barra na largura dos ombros, com as palmas para você. / Puxe até a parte de cima do peito com os cotovelos perto do corpo. / Volte devagar até estender os braços.
barra-fixa|Barra Fixa|costas|biceps,antebracos,abdomen|corpo|corpo||barra fixa pronada,pull up
Segure a barra além da largura dos ombros, com as palmas para a frente. / Puxe até o queixo passar da barra, sem balançar. / Desça até quase estender os braços. / Um elástico ou a máquina assistida ajudam no começo.
barra-fixa-supinada|Barra Fixa Supinada|costas,biceps|antebracos,abdomen|corpo|corpo||chin up
Segure a barra na largura dos ombros, com as palmas para você. / Suba até o queixo passar da barra. / Desça devagar, sem soltar o corpo.
barra-fixa-assistida|Barra Fixa Assistida na Máquina|costas|biceps,antebracos|maquina|maquina||graviton,barra assistida
Apoie os joelhos ou os pés na plataforma da máquina. / Puxe até o queixo chegar à altura das mãos. / Desça devagar. Nesta máquina, mais peso significa mais ajuda.
remada-serrote|Remada Unilateral Halteres, Pegada Neutra (Serrote)|costas|biceps,ombros,antebracos|halter|halter|serrote|serrote,remada unilateral,remada unilateral com halter,remada serrote
Apoie um joelho e a mão no banco, com as costas retas. / Puxe o halter em direção ao quadril, com o cotovelo perto do corpo. / Desça até estender o braço, sem girar o tronco. / Faça os dois lados.
remada-maquina-pronada|Remada Máquina (Pegada Pronada)|costas|biceps,ombros,trapezio|maquina|maquina|remada|remada maquina,remada na maquina
Ajuste o apoio do peito para os braços ficarem estendidos no início. / Puxe com as palmas para baixo, juntando as escápulas. / Pare um instante e volte devagar, sem tirar o peito do apoio.
remada-baixa|Remada Baixa na Polia com Triângulo|costas|biceps,trapezio,antebracos|polia|maquina|remada|remada baixa,remada sentada,remada baixa triangulo
Sente com os joelhos levemente dobrados e as costas retas. / Puxe o triângulo até a barriga, juntando as escápulas. / Volte até estender os braços, sem curvar as costas.
remada-curvada|Remada Curvada com Barra|costas|biceps,trapezio,lombar,posteriores|barra|barra||remada curvada,remada com barra
Dobre um pouco os joelhos e incline o tronco com as costas retas. / Puxe a barra em direção ao umbigo. / Desça com controle, sem mudar a posição do tronco. / Se a lombar cansar antes, reduza a carga ou use uma versão com apoio.
remada-cavalinho|Remada Cavalinho|costas|biceps,trapezio,lombar|maquina|anilhas||cavalinho,remada t,t bar
Firme os pés e mantenha as costas retas. / Puxe a carga até perto do tronco, juntando as escápulas. / Desça devagar até estender os braços.
remada-articulada|Remada Articulada|costas|biceps,trapezio|maquina|anilhas|remada|remada hammer
Ajuste o apoio do peito e coloque a mesma carga dos dois lados. / Puxe os cotovelos para trás, juntando as escápulas. / Volte devagar, sem soltar o peso.
pulldown-braco-reto|Pulldown com Braços Estendidos|costas|triceps,abdomen|polia|maquina||pulldown,pulldown na polia,pullover na polia
Fique de frente para a polia alta, com os braços quase estendidos. / Leve a barra até as coxas em arco. / Suba devagar até a altura da cabeça, com o tronco firme.
levantamento-terra|Levantamento Terra|posteriores,gluteos|lombar,costas,quadriceps,trapezio,antebracos|barra|barra||terra,deadlift
Comece com a barra perto das canelas e as costas retas. / Empurre o chão com os pés e suba com a barra junto ao corpo. / Termine em pé, sem jogar o tronco para trás. / Desça com controle, levando o quadril para trás.
extensao-lombar|Extensão Lombar no Banco|lombar|gluteos,posteriores|corpo|corpo||hiperextensao,extensao lombar,banco romano,hiperextensao lombar
Ajuste o apoio logo abaixo do quadril. / Desça o tronco com as costas retas. / Suba até alinhar o corpo, sem passar dessa linha.
desenvolvimento-maquina|Desenvolvimento Máquina (Pegada Pronada)|ombros|triceps,trapezio|maquina|maquina|desenvolvimento|desenvolvimento maquina,shoulder press
Ajuste o banco para as pegadas ficarem na altura dos ombros. / Empurre para cima com as costas apoiadas. / Desça devagar até a altura das orelhas. / Não encolha os ombros durante o movimento.
desenvolvimento-halteres|Desenvolvimento com Halteres|ombros|triceps,trapezio|halter|halter||desenvolvimento halter
Sente com as costas apoiadas e os halteres na altura das orelhas. / Empurre para cima sem bater os halteres. / Desça com controle até a posição inicial.
desenvolvimento-militar|Desenvolvimento Militar com Barra|ombros|triceps,trapezio,abdomen|barra|barra||desenvolvimento militar,militar,desenvolvimento com barra,overhead press
Em pé, segure a barra na altura da parte de cima do peito. / Contraia o abdômen e empurre a barra acima da cabeça. / Desça com controle, sem arquear a lombar.
desenvolvimento-arnold|Desenvolvimento Arnold|ombros|triceps,trapezio|halter|halter||arnold press,arnold
Comece com os halteres à frente do rosto e as palmas para você. / Gire as palmas para a frente enquanto empurra para cima. / Volte pelo mesmo caminho.
elevacao-lateral-halteres|Elevação Lateral com Halteres|ombros|trapezio|halter|halter|elevacao-lateral|elevacao lateral
Em pé, segure os halteres ao lado do corpo. / Suba os braços até a altura dos ombros, com os cotovelos levemente dobrados. / Desça devagar, sem balançar o tronco.
elevacao-lateral-polia|Elevação Lateral na Polia|ombros|trapezio|polia|maquina|elevacao-lateral|elevacao lateral no cabo
Fique de lado para a polia baixa e segure com a mão de fora. / Suba o braço até a altura do ombro. / Desça devagar, sem deixar o cabo puxar de uma vez.
elevacao-lateral-maquina|Elevação Lateral na Máquina|ombros|trapezio|maquina|maquina|elevacao-lateral|elevacao lateral maquina
Alinhe os ombros com o eixo da máquina. / Suba os braços até a altura dos ombros. / Desça devagar, sem deixar os pesos baterem.
elevacao-frontal|Elevação Frontal com Halteres|ombros|peito,trapezio|halter|halter||elevacao frontal
Em pé, segure os halteres à frente das coxas. / Suba até a altura dos ombros, com os braços quase estendidos. / Desça devagar, sem balançar.
crucifixo-inverso-maquina|Crucifixo Inverso na Máquina|ombros|costas,trapezio|maquina|maquina||crucifixo inverso,voador inverso,peck deck invertido,posterior de ombro,crucifixo invertido
Sente de frente para o encosto, com as pegadas na altura dos ombros. / Abra os braços para trás com os cotovelos levemente dobrados. / Volte devagar, mantendo o peito no apoio.
crucifixo-inverso-halteres|Crucifixo Inverso com Halteres|ombros|costas,trapezio|halter|halter||crucifixo invertido com halteres
Incline o tronco à frente com as costas retas. / Abra os braços para os lados com os cotovelos levemente dobrados. / Desça com controle, sem usar impulso.
face-pull|Face Pull na Polia|ombros|trapezio,costas|polia|maquina||face pull,puxada para o rosto
Prenda a corda na altura do rosto. / Puxe em direção ao rosto, abrindo os cotovelos para os lados. / Volte devagar até estender os braços.
remada-alta|Remada Alta com Barra|ombros,trapezio|biceps,antebracos|barra|barra||remada alta
Segure a barra na largura dos ombros. / Suba junto ao corpo até a altura do peito, com os cotovelos guiando. / Desça devagar. Use amplitude menor se o ombro incomodar.
encolhimento-halteres|Encolhimento com Halteres|trapezio|antebracos|halter|halter||encolhimento,encolhimento de ombros
Em pé, segure os halteres ao lado do corpo. / Suba os ombros em direção às orelhas, sem girá-los. / Pare um instante e desça devagar.
encolhimento-barra|Encolhimento com Barra|trapezio|antebracos|barra|barra||
Segure a barra à frente das coxas com os braços estendidos. / Suba os ombros na vertical. / Desça com controle, sem balançar.
rosca-polia-corda|Rosca Direta na Polia Baixa com Corda|biceps|antebracos|polia|maquina|rosca|rosca com corda,rosca na polia com corda,rosca martelo na polia
Prenda a corda na polia baixa e segure com as palmas uma de frente para a outra. / Dobre os cotovelos mantendo-os ao lado do corpo. / Pare um instante em cima e desça devagar. / Não balance o tronco.
rosca-polia-barra|Rosca Direta na Polia Baixa com Barra|biceps|antebracos|polia|maquina|rosca|rosca na polia,rosca no cabo
Segure a barra com as palmas para cima, em frente à polia baixa. / Dobre os cotovelos sem levá-los à frente. / Desça até quase estender os braços.
rosca-direta-barra|Rosca Direta com Barra|biceps|antebracos|barra|barra||rosca direta,rosca barra w
Em pé, segure a barra na largura dos ombros, com as palmas para a frente. / Suba a barra com os cotovelos parados ao lado do corpo. / Desça devagar, sem jogar o quadril.
rosca-alternada|Rosca Alternada com Halteres|biceps|antebracos|halter|halter||rosca alternada,rosca com halteres
Segure um halter em cada mão, ao lado do corpo. / Suba um de cada vez, girando a palma para cima. / Desça com controle antes de trocar o braço.
rosca-martelo|Rosca Martelo|biceps,antebracos||halter|halter||martelo,rosca martelo com halteres
Segure os halteres com as palmas voltadas para o corpo. / Suba mantendo os punhos retos e os cotovelos parados. / Desça devagar.
rosca-scott-maquina|Rosca Scott na Máquina|biceps|antebracos|maquina|maquina||rosca scott,scott maquina
Ajuste o banco para as axilas encostarem no apoio. / Suba sem tirar os braços do apoio. / Desça devagar, sem estender de uma vez.
rosca-scott-barra|Rosca Scott com Barra W|biceps|antebracos|barra|barra||scott com barra
Apoie a parte de trás dos braços no banco Scott. / Suba a barra até perto dos ombros. / Desça devagar até quase estender os cotovelos.
rosca-concentrada|Rosca Concentrada|biceps|antebracos|halter|halter||concentrada
Sente e apoie o cotovelo na parte de dentro da coxa. / Suba o halter sem mover o braço de cima. / Desça devagar e depois faça o outro lado.
rosca-inclinada|Rosca Inclinada com Halteres|biceps|antebracos|halter|halter||rosca banco inclinado
Deite no banco inclinado com os braços soltos. / Suba os halteres sem levar os cotovelos à frente. / Desça até estender os braços com controle.
rosca-punho|Rosca de Punho com Barra|antebracos||barra|barra||rosca punho,flexao de punho
Apoie os antebraços nas coxas, com as palmas para cima. / Suba a barra dobrando só os punhos. / Desça devagar, com carga leve.
rosca-punho-inversa|Rosca de Punho Inversa|antebracos||barra|barra||extensao de punho,rosca punho inversa
Apoie os antebraços nas coxas, com as palmas para baixo. / Suba as mãos dobrando só os punhos. / Desça devagar, com carga leve.
rosca-inversa|Rosca Inversa com Barra|antebracos|biceps|barra|barra||rosca inversa
Segure a barra com as palmas para baixo. / Dobre os cotovelos mantendo os punhos retos. / Desça devagar até estender os braços.
caminhada-fazendeiro|Caminhada do Fazendeiro|antebracos,trapezio|abdomen,gluteos|halter|tempo||farmer walk,passeio do fazendeiro
Segure um peso em cada mão, com o corpo reto. / Caminhe com passos curtos e firmes. / Pare antes de perder a postura ou a pegada.
triceps-polia-barra-w|Tríceps na Polia Barra W|triceps|antebracos|polia|maquina|triceps-polia|triceps polia,triceps na polia,triceps barra w,triceps pulley,triceps pushdown
Fique de frente para a polia alta, com os cotovelos junto ao corpo. / Empurre a barra para baixo até estender os braços. / Volte devagar até os cotovelos passarem um pouco de 90 graus. / Só os antebraços se movem.
triceps-frances-corda|Tríceps Francês na Polia com Corda|triceps||polia|maquina|triceps-frances|triceps frances,triceps frances na polia,triceps acima da cabeca
Fique de costas para a polia, com a corda atrás da cabeça. / Estenda os braços mantendo os cotovelos apontados para a frente. / Volte devagar até sentir o tríceps alongar. / Mantenha o abdômen firme para não arquear a lombar.
triceps-corda|Tríceps na Polia com Corda|triceps|antebracos|polia|maquina|triceps-polia|triceps corda
Segure a corda com os cotovelos junto ao corpo. / Empurre para baixo e afaste as pontas no final. / Volte devagar, sem mover os cotovelos.
triceps-testa|Tríceps Testa com Barra W|triceps||barra|barra||triceps testa,skull crusher
Deite com a barra acima do peito e os braços estendidos. / Dobre os cotovelos levando a barra perto da testa. / Estenda de volta sem abrir os cotovelos. / Comece com carga leve.
triceps-frances-halter|Tríceps Francês com Halter|triceps||halter|halter||
Segure o halter acima da cabeça com as duas mãos. / Desça atrás da cabeça, dobrando os cotovelos. / Estenda os braços sem arquear a lombar.
triceps-coice|Tríceps Coice com Halter|triceps|ombros|halter|halter||triceps coice,coice,kickback
Incline o tronco e deixe o braço ao lado do corpo. / Estenda o cotovelo levando o halter para trás. / Volte devagar, sem mover o braço de cima.
triceps-maquina|Tríceps na Máquina|triceps|ombros,peito|maquina|maquina||triceps maquina,mergulho maquina
Ajuste o banco e segure as pegadas ao lado do corpo. / Empurre até estender os braços. / Volte devagar, sem levantar os ombros.
triceps-banco|Tríceps no Banco|triceps|ombros,peito|corpo|corpo||mergulho no banco,triceps banco
Apoie as mãos na borda do banco, com os dedos para a frente. / Desça o quadril perto do banco até os cotovelos ficarem perto de 90 graus. / Empurre de volta. Pare se sentir desconforto no ombro.
supino-fechado|Supino Fechado com Barra|triceps|peito,ombros|barra|barra||supino fechado,supino pegada fechada
Segure a barra na largura dos ombros. / Desça até a parte de baixo do peito, com os cotovelos perto do corpo. / Suba até estender os braços.
cadeira-extensora|Cadeira Extensora|quadriceps||maquina|maquina|extensao-joelho|extensora,extensao de joelho,extensao de pernas,leg extension
Alinhe os joelhos com o eixo da máquina e apoie as costas. / Estenda as pernas sem levantar o quadril do banco. / Pare um instante em cima. / Desça devagar, sem deixar os pesos baterem.
leg-press-45-afastado|Leg Press 45 Pés Afastados|quadriceps,gluteos|adutores,posteriores|maquina|anilhas|leg-press|leg press pes afastados
Coloque os pés na plataforma além da largura dos ombros. / Destrave e desça até onde a lombar continua apoiada. / Empurre com o pé inteiro, com os joelhos na direção dos pés. / Não trave os joelhos no final.
leg-press-45|Leg Press 45|quadriceps,gluteos|posteriores,adutores|maquina|anilhas|leg-press|leg press,leg 45,leg press 45 graus
Coloque os pés na largura do quadril, no meio da plataforma. / Desça com controle, sem tirar a lombar do encosto. / Empurre com o pé inteiro, sem travar os joelhos.
leg-press-horizontal|Leg Press Horizontal|quadriceps,gluteos|posteriores,adutores|maquina|maquina|leg-press|leg horizontal
Ajuste o banco para começar com os joelhos perto de 90 graus. / Empurre a plataforma com o pé inteiro. / Volte devagar, sem deixar os pesos baterem.
agachamento-hack|Agachamento Hack|quadriceps|gluteos,adutores|maquina|anilhas|hack|hack,hack machine,hack squat
Apoie as costas e os ombros e coloque os pés na largura do quadril. / Destrave e desça com controle, com os joelhos na direção dos pés. / Empurre a plataforma sem travar os joelhos. / Trave a máquina antes de sair.
agachamento-livre|Agachamento Livre com Barra|quadriceps,gluteos|adutores,posteriores,lombar|barra|barra|agachamento|agachamento,agachamento livre,agachamento com barra,back squat
Apoie a barra na parte de cima das costas e contraia o abdômen. / Desça levando o quadril para trás e para baixo, com o pé inteiro no chão. / Suba com os joelhos na direção dos pés. / Use os apoios de segurança do suporte.
agachamento-frontal|Agachamento Frontal com Barra|quadriceps|gluteos,abdomen,adutores|barra|barra||agachamento frontal,front squat
Apoie a barra na frente dos ombros, com os cotovelos altos. / Desça com o tronco o mais reto que conseguir. / Suba empurrando o chão com o pé inteiro.
agachamento-smith|Agachamento no Smith|quadriceps,gluteos|adutores,posteriores|maquina|barra||agachamento smith,agachamento guiado
Posicione a barra na parte de cima das costas e destrave. / Desça com os pés um pouco à frente do corpo. / Suba sem travar os joelhos e trave a barra ao terminar.
agachamento-taca|Agachamento Taça com Halter|quadriceps,gluteos|adutores,abdomen|halter|halter||agachamento goblet,goblet squat,agachamento com halter
Segure o halter na vertical, junto ao peito. / Desça com o tronco reto e o pé inteiro no chão. / Suba com os joelhos na direção dos pés.
agachamento-bulgaro|Agachamento Búlgaro com Halteres|quadriceps,gluteos|adutores,posteriores|halter|halter||bulgaro,agachamento bulgaro
Apoie o peito do pé de trás no banco. / Desça na vertical, com o joelho da frente na direção do pé. / Suba empurrando com a perna da frente. / Faça os dois lados.
afundo-halteres|Afundo com Halteres|quadriceps,gluteos|adutores,posteriores|halter|halter||afundo,avanco,lunge
Dê um passo à frente e mantenha o tronco reto. / Desça até o joelho de trás chegar perto do chão. / Suba empurrando com a perna da frente. / Faça os dois lados.
passada-halteres|Passada com Halteres|quadriceps,gluteos|adutores,posteriores|halter|halter||passada,passada caminhando,avanco caminhando
Segure os halteres ao lado do corpo. / Dê um passo longo e desça com controle. / Suba já passando a outra perna à frente. / Conte as repetições de cada perna.
subida-banco|Subida no Banco|quadriceps,gluteos|posteriores,panturrilhas|corpo|corpo||step up,subida no caixote
Apoie o pé inteiro em um banco firme. / Suba empurrando com a perna de cima, sem impulso. / Desça devagar. / Faça os dois lados.
mesa-flexora|Mesa Flexora|posteriores|panturrilhas|maquina|maquina|mesa-flexora|flexora deitado,flexora deitada,leg curl deitado
Deite com os joelhos logo depois da borda do apoio. / Dobre as pernas levando o rolo em direção ao glúteo. / Mantenha o quadril encostado no apoio. / Desça devagar até quase estender.
cadeira-flexora|Cadeira Flexora|posteriores|panturrilhas|maquina|maquina|cadeira-flexora|flexora sentado,flexora sentada,flexora,leg curl sentado
Alinhe os joelhos com o eixo da máquina e prenda bem as coxas. / Dobre as pernas levando o rolo para baixo e para trás. / Volte devagar até quase estender.
flexora-em-pe|Flexora em Pé|posteriores|panturrilhas|maquina|maquina||flexora unilateral em pe
Apoie a coxa e ajuste o rolo acima do calcanhar. / Dobre a perna sem mover o quadril. / Desça devagar e depois faça o outro lado.
stiff-barra|Stiff com Barra|posteriores,gluteos|lombar,antebracos|barra|barra||stiff,terra romeno,levantamento terra romeno
Em pé, segure a barra junto às coxas, com os joelhos levemente dobrados. / Leve o quadril para trás, com as costas retas. / Desça até sentir a parte de trás da coxa alongar. / Suba empurrando o quadril à frente.
stiff-halteres|Stiff com Halteres|posteriores,gluteos|lombar,antebracos|halter|halter||terra romeno com halteres
Segure os halteres à frente das coxas. / Leve o quadril para trás, com as costas retas e os joelhos levemente dobrados. / Suba contraindo os glúteos.
flexao-nordica|Flexão Nórdica|posteriores|gluteos,panturrilhas|corpo|corpo||nordic curl,flexora nordica
Ajoelhe em um apoio macio com os tornozelos bem presos. / Desça o corpo à frente o mais devagar que conseguir. / Use as mãos para amortecer e voltar. / É um exercício exigente: comece com poucas repetições.
aducao-maquina|Adução de Quadril Máquina|adutores||maquina|maquina|aducao|cadeira adutora,adutora,aducao de quadril,aducao
Ajuste a abertura para uma posição confortável. / Feche as pernas sem descolar as costas do encosto. / Abra devagar, sem deixar os pesos baterem.
aducao-polia|Adução de Quadril na Polia|adutores||polia|maquina||aducao na polia
Prenda a tornozeleira na perna mais perto da polia baixa. / Leve a perna para dentro, cruzando à frente do corpo. / Volte devagar e depois faça o outro lado.
abducao-maquina|Abdução de Quadril Máquina|gluteos||maquina|maquina|abducao|cadeira abdutora,abdutora,abducao de quadril,abducao
Sente com as costas apoiadas e os joelhos contra as almofadas. / Abra as pernas sem impulso. / Feche devagar, controlando o peso.
elevacao-pelvica|Elevação Pélvica com Barra|gluteos|posteriores,quadriceps|barra|barra||elevacao pelvica,hip thrust
Apoie as costas em um banco e a barra, com proteção, sobre o quadril. / Suba o quadril até alinhar tronco e coxas. / Pare um instante contraindo os glúteos. / Desça devagar, sem arquear a lombar.
elevacao-pelvica-maquina|Elevação Pélvica na Máquina|gluteos|posteriores,quadriceps|maquina|anilhas||hip thrust maquina
Ajuste o cinto ou o apoio sobre o quadril. / Suba até alinhar tronco e coxas. / Desça com controle, mantendo os pés firmes.
ponte-gluteos|Ponte de Glúteos no Chão|gluteos|posteriores,abdomen|corpo|corpo||ponte,glute bridge
Deite de costas com os joelhos dobrados e os pés no chão. / Suba o quadril contraindo os glúteos. / Desça devagar, sem relaxar no chão.
gluteo-polia|Glúteo na Polia|gluteos|posteriores|polia|maquina||coice na polia,extensao de quadril na polia
Prenda a tornozeleira na polia baixa e segure no apoio. / Leve a perna para trás sem arquear a lombar. / Volte devagar e depois faça o outro lado.
gluteo-maquina|Glúteo na Máquina|gluteos|posteriores|maquina|maquina||gluteo maquina,coice na maquina
Apoie o tronco e coloque o pé na plataforma. / Empurre para trás até quase estender a perna. / Volte devagar e depois faça o outro lado.
agachamento-sumo|Agachamento Sumô com Halter|gluteos,adutores|quadriceps,posteriores|halter|halter||agachamento sumo,sumo
Afaste os pés além dos ombros, com as pontas para fora. / Segure o halter entre as pernas, com o tronco reto. / Desça com os joelhos na direção dos pés e suba contraindo os glúteos.
terra-sumo|Levantamento Terra Sumô|gluteos,posteriores|adutores,quadriceps,lombar,trapezio,antebracos|barra|barra||
Afaste bem os pés e segure a barra por dentro dos joelhos. / Suba empurrando o chão, com as costas retas. / Desça com controle, com a barra perto do corpo.
balanco-kettlebell|Balanço com Kettlebell|gluteos,posteriores|lombar,abdomen,antebracos|kettlebell|halter||kettlebell swing,swing
Segure o kettlebell com as duas mãos e leve o quadril para trás. / Estenda o quadril com força para o peso subir até o peito. / Deixe voltar entre as pernas, com as costas retas. / Os braços só acompanham.
panturrilha-sentado|Panturrilha Sentado Máquina|panturrilhas||maquina|maquina|panturrilha|panturrilha sentado,soleo,gemeos sentado
Apoie a ponta dos pés na plataforma e ajuste o apoio sobre as coxas. / Suba os calcanhares o máximo que conseguir. / Pare um instante e desça devagar até alongar.
panturrilha-em-pe|Panturrilha em Pé na Máquina|panturrilhas||maquina|maquina||panturrilha em pe,gemeos em pe,panturrilha
Apoie os ombros e coloque a ponta dos pés na plataforma. / Suba os calcanhares com os joelhos quase estendidos. / Desça devagar até alongar.
panturrilha-leg-press|Panturrilha no Leg Press|panturrilhas||maquina|anilhas||panturrilha no leg
Apoie só a ponta dos pés na parte de baixo da plataforma. / Mantenha as travas de segurança no lugar. / Empurre com a ponta dos pés e volte devagar.
panturrilha-livre|Panturrilha em Pé no Degrau|panturrilhas||corpo|corpo||panturrilha livre,panturrilha no degrau
Apoie a ponta dos pés em um degrau e segure em algo firme. / Suba o mais alto que conseguir. / Desça devagar, com os calcanhares abaixo do degrau.
prancha|Prancha|abdomen|lombar,ombros|corpo|tempo|prancha|prancha frontal,plank,prancha abdominal
Apoie os antebraços no chão, com os cotovelos abaixo dos ombros. / Mantenha o corpo reto da cabeça aos pés. / Contraia o abdômen e respire normalmente. / Pare quando o quadril começar a cair.
prancha-lateral|Prancha Lateral|abdomen|ombros,gluteos|corpo|tempo||
Deite de lado e apoie um antebraço no chão. / Suba o quadril até alinhar o corpo. / Segure e depois faça o outro lado.
abdominal-crunch|Abdominal Curto no Chão|abdomen||corpo|corpo||abdominal,crunch,abdominal supra,abdominal reto
Deite com os joelhos dobrados e os pés no chão. / Tire os ombros do chão, contraindo o abdômen. / Desça devagar, sem puxar o pescoço.
abdominal-maquina|Abdominal na Máquina|abdomen||maquina|maquina||abdominal maquina
Ajuste o banco e segure as pegadas. / Curve o tronco à frente usando o abdômen. / Volte devagar, sem deixar os pesos baterem.
abdominal-polia|Abdominal na Polia com Corda|abdomen||polia|maquina||abdominal na polia,abdominal corda
Ajoelhe de frente para a polia alta, com a corda ao lado da cabeça. / Curve o tronco levando os cotovelos em direção às coxas. / Volte devagar, sem mover o quadril.
abdominal-infra|Abdominal Infra no Chão|abdomen||corpo|corpo||abdominal infra,elevacao de pernas deitado,infra
Deite com as costas apoiadas no chão. / Leve os joelhos em direção ao peito, tirando um pouco o quadril do chão. / Desça as pernas devagar, sem a lombar perder o apoio.
elevacao-pernas-barra|Elevação de Pernas na Barra|abdomen|antebracos|corpo|corpo||elevacao de pernas,abdominal na barra
Segure a barra com o corpo parado. / Suba os joelhos ou as pernas sem balançar. / Desça devagar até a posição inicial.
abdominal-obliquo|Abdominal Oblíquo no Chão|abdomen||corpo|corpo||obliquo,abdominal bicicleta,abdominal cruzado
Deite com as mãos ao lado da cabeça e os joelhos dobrados. / Leve um ombro em direção ao joelho oposto. / Alterne os lados, sem puxar o pescoço.
giro-russo|Giro Russo|abdomen|lombar|corpo|corpo||russian twist,rotacao russa
Sente com os joelhos dobrados e incline um pouco o tronco para trás. / Gire de um lado para o outro com controle. / Mantenha as costas retas.
roda-abdominal|Roda Abdominal|abdomen|costas,ombros,lombar|corpo|corpo||ab wheel,rolinho abdominal
Ajoelhe e segure a roda abaixo dos ombros. / Avance só até onde a lombar continua firme. / Volte contraindo o abdômen.
inseto-morto|Inseto Morto|abdomen|lombar|corpo|corpo||dead bug
Deite com os braços para cima e os joelhos a 90 graus. / Estenda um braço e a perna oposta sem a lombar sair do chão. / Volte e alterne os lados.
esteira|Esteira|quadriceps,panturrilhas|gluteos,posteriores|cardio|cardio|esteira|corrida na esteira,caminhada na esteira
Prenda a chave de segurança na roupa. / Comece caminhando e aumente a velocidade aos poucos. / Reduza o ritmo nos minutos finais antes de parar.
bicicleta-ergometrica|Bicicleta Ergométrica|quadriceps|gluteos,panturrilhas,posteriores|cardio|cardio|bicicleta|bicicleta,bike,spinning
Ajuste o banco para o joelho ficar levemente dobrado embaixo. / Pedale com ritmo constante. / Aumente a resistência aos poucos e desacelere no final.
eliptico|Elíptico|quadriceps,gluteos|posteriores,costas|cardio|cardio||transport,transport eliptico
Suba com a máquina parada e segure nas barras. / Mantenha o tronco reto e o pé inteiro apoiado. / Aumente a resistência aos poucos.
escada-ergometrica|Escada Ergométrica|gluteos,quadriceps|panturrilhas,posteriores|cardio|cardio|escada|escada,simulador de escada,stair
Comece em velocidade baixa. / Pise com o pé inteiro e use as mãos só para equilíbrio. / Mantenha o tronco reto e desacelere no final.
remo-ergometrico|Remo Ergométrico|costas,quadriceps|posteriores,gluteos,biceps|cardio|cardio||remo,remador
Prenda os pés e segure com os braços estendidos. / Empurre primeiro com as pernas, depois leve o tronco e puxe com os braços. / Volte na ordem inversa, com controle.
`;

const congelar = (o) => { for (const v of Object.values(o)) if (Array.isArray(v)) Object.freeze(v); return Object.freeze(o); };
const lista = (t) => (t ? t.split(',') : []);
export const BIBLIOTECA = Object.freeze(TEXTO.trim().split('\n').reduce((saida, linha, i, todas) => {
  if (i % 2) return saida;
  const [id, nome, prim, sec, equipamento, tipo, figura, apelidos] = linha.split('|');
  const primarios = lista(prim);
  saida.push(congelar({ id, nome, apelidos: lista(apelidos), grupo: primarios[0], primarios, secundarios: lista(sec), equipamento, tipo, figura: figura || null, instrucoes: todas[i + 1].split(' / ') }));
  return saida;
}, []));

// ---------- busca ----------
export const limparNome = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const VAZIAS = new Set(['de', 'do', 'da', 'com', 'na', 'no', 'nas', 'nos', 'em', 'e', 'a', 'o', 'para', 'pegada']);
/** Palavras que contam, no singular: "halteres" e "halter" são a mesma coisa. */
const palavras = (s) => limparNome(s).split(' ').filter((p) => p && !VAZIAS.has(p)).map((p) => (p === 'halteres' ? 'halter' : p.length > 4 && !/(ps|ss)$/.test(p) ? p.replace(/s$/, '') : p));

const indices = new WeakMap();
function indice(item) {
  let r = indices.get(item);
  if (!r) {
    const nomes = [item.nome, ...(item.apelidos ?? [])];
    indices.set(item, r = {
      limpos: nomes.map(limparNome), conjuntos: nomes.map((n) => new Set(palavras(n))),
      tudo: `${nomes.map(limparNome).join(' ')} ${limparNome(EQUIPAMENTOS[item.equipamento] ?? item.equipamento)} ${[item.grupo, ...(item.primarios ?? [])].map((g) => limparNome(GRUPOS[g])).join(' ')}`,
    });
  }
  return r;
}
const juntar = (proprios) => [...(proprios ?? []), ...BIBLIOTECA];

export const acharPorId = (id, proprios) => (id ? juntar(proprios).find((x) => x.id === id) ?? null : null);

// Sozinhas, estas palavras servem a movimentos diferentes ("flexão de joelho"): só valem com o nome igual.
const AMBIGUAS = new Set(['flexao', 'apoio', 'ponte', 'coice', 'infra', 'abducao', 'aducao', 'martelo', 'transport', 'militar']);
const porNome = new Map(); // só da biblioteca, que não muda
function acharNaBiblioteca(nome) {
  const s = limparNome(nome);
  if (porNome.has(s)) return porNome.get(s);
  let melhor = BIBLIOTECA.find((x) => indice(x).limpos.includes(s)) ?? null;
  if (!melhor) {
    // "Supino reto barra 3x10": vale o nome ou apelido mais específico cujas palavras estejam todas no texto.
    const tem = new Set(palavras(s));
    let pontos = 0;
    for (const x of BIBLIOTECA) for (const c of indice(x).conjuntos) {
      if (c.size > pontos && !(c.size === 1 && AMBIGUAS.has([...c][0])) && [...c].every((p) => tem.has(p))) { melhor = x; pontos = c.size; }
    }
  }
  if (porNome.size > 2000) porNome.clear();
  porNome.set(s, melhor);
  return melhor;
}
/** Nome igual (sem acento nem maiúscula) ou, na falta, o item mais específico contido no nome. */
export function acharPorNome(nome, proprios) {
  const s = limparNome(nome);
  if (!s) return null;
  return (proprios ?? []).find((x) => indice(x).limpos.includes(s)) ?? acharNaBiblioteca(nome);
}

export function buscar(texto = '', { grupo = null, equipamento = null, proprios = [] } = {}) {
  const s = limparNome(texto), partes = s.split(' ').filter((p) => p && !VAZIAS.has(p));
  const saida = [];
  for (const x of juntar(proprios)) {
    if ((grupo && x.grupo !== grupo && !(x.primarios ?? []).includes(grupo)) || (equipamento && x.equipamento !== equipamento)) continue;
    const { limpos, tudo } = indice(x), inicios = ` ${tudo}`;
    if (!partes.every((p) => inicios.includes(` ${p}`) || (p.length > 2 && tudo.includes(p)))) continue;
    const pontos = !s ? 0 : limpos.includes(s) ? 3 : limpos[0].startsWith(s) ? 2 : limpos.some((n) => ` ${n}`.includes(` ${s}`)) ? 1 : 0;
    saida.push([pontos, x]);
  }
  return saida.sort((a, b) => b[0] - a[0] || a[1].nome.localeCompare(b[1].nome, 'pt-BR')).map(([, x]) => x);
}

// ---------- músculos ----------
// Último recurso para nomes que não estão na biblioteca. Na dúvida, nenhum: melhor "sem grupo" do que errado.
const PISTAS = [
  [/combinad|circuito|alongamento|mobilidade|aquecimento/, ''],
  [/panturrilha|gemeos|soleo/, 'panturrilhas'], [/abdominal|abdomen|prancha|obliquo/, 'abdomen'],
  [/\badu(cao|tor)/, 'adutores'], [/\babdu(cao|tor)|gluteo|pelvica/, 'gluteos'],
  [/encolhimento|trapezio/, 'trapezio'], [/lombar/, 'lombar'],
  [/flexora|flexao de (joelho|perna)|stiff|romeno|posterior(es)? (de|da) coxa/, 'posteriores'], [/extensora/, 'quadriceps'],
  [/agachamento|leg press|afundo|avanco|passada|bulgaro|\bhack\b/, 'quadriceps,gluteos', 'adutores,posteriores'],
  [/triceps/, 'triceps'], [/punho|antebraco/, 'antebracos'], [/rosca|biceps/, 'biceps', 'antebracos'],
  [/crucifixo inver|posterior(es)? (de |do )?(ombro|deltoide)|deltoide/, 'ombros', 'trapezio'],
  [/desenvolvimento|elevacao (lateral|frontal)|ombro/, 'ombros'],
  [/supino|crucifixo|cross ?over|peitoral|\bpeito\b/, 'peito', 'ombros'],
  [/remada|puxada|pulldown|dorsal|\bcostas\b/, 'costas', 'biceps'],
];
export function musculosDoExercicio(ex, proprios) {
  if (typeof ex === 'string') ex = { nome: ex };
  if (ex?.primarios?.length) return { primarios: [...ex.primarios], secundarios: [...(ex.secundarios ?? [])], inferido: false };
  // Nome idêntico ao de um exercício conhecido vale mais que o dbId: a pessoa pode ter renomeado o item da ficha.
  const s = limparNome(ex?.nome);
  const igual = acharPorNome(ex?.nome, proprios);
  const item = (igual && indice(igual).limpos.includes(s) ? igual : null) ?? acharPorId(ex?.dbId, proprios) ?? igual;
  if (item?.primarios?.length) return { primarios: [...item.primarios], secundarios: [...(item.secundarios ?? [])], inferido: true };
  const pista = PISTAS.find(([re]) => re.test(s));
  return { primarios: lista(pista?.[1]), secundarios: lista(pista?.[2]), inferido: true };
}
