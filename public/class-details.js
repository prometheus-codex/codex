// CODEX — classes completas para leitura na Biblioteca.
// Resumos próprios em português, com números e efeitos. Sem texto copiado
// do 5etools ou dos livros; o link de cada classe leva ao texto de referência.
const CLASS_DETAILS = {
  'Artífice': {
    primary:'Inteligência', role:'Inventor e conjurador de apoio que transforma objetos comuns em itens mágicos.',
    overview:'O artífice mistura magia e oficina: prepara magias com ferramentas, replica itens mágicos para o grupo e escolhe uma especialidade — elixires, armadura arcana, canhão místico ou companheiro de aço. Brilha preparando soluções antes da luta e equipando os aliados.',
    tools:'Ferramentas de ladrão, ferramentas de funileiro e um tipo de ferramentas de artesão',
    multiclass:'Exige Inteligência 13. Ao multiclassar para artífice: armaduras leves e médias, escudos e ferramentas de ladrão e de funileiro.',
    spellcasting:'Inteligência conjura. Usa ferramentas de artesão (ou o foco da especialidade) como foco. Prepara magias da lista de artífice (2 no 1º nível, até 15 no 20º; pode trocar a lista após descanso longo); truques: 2 (3 no 10º, 4 no 14º), além de Consertar sempre conhecido pela Magia de Funileiro, que também cria um item mundano pequeno por 1 hora. Pode conjurar como ritual uma magia preparada com a marca de ritual. Espaços são de meio-conjurador, mas começam já no 1º nível.',
    notes:['Planos de item replicável conhecidos: 4 no 2º nível, 5 no 6º, 6 no 10º, 7 no 14º e 8 no 18º; itens replicados ativos ao mesmo tempo: 2, depois 3 no 6º, 4 no 10º, 5 no 14º e 6 no 18º. Sintonias simultâneas: 3 (4 no 10º, 5 no 14º, 6 no 18º).',
      'Ao subir de nível pode trocar um plano conhecido por outro. Itens replicados perdem a magia se você morrer ou trocar o plano.']
  },
  'Bárbaro': {
    primary:'Força', role:'Lutador corpo a corpo de dano e resistência brutos, movido pela Fúria.',
    overview:'O bárbaro entra em Fúria para resistir a dano físico, bater mais forte com Força e atravessar o campo de batalha. Não usa magia própria: sua progressão é corpo, instinto, maestria em armas e o caminho da subclasse.',
    tools:'Nenhuma', multiclass:'Exige Força 13. Ao multiclassar para bárbaro: escudos e armas simples e marciais.',
    spellcasting:'Não conjura magias pela classe base.',
    notes:['Dano extra da Fúria em ataques corpo a corpo com Força: +2 (1º–8º), +3 (9º–15º) e +4 (16º–20º).',
      'A Fúria dura até 10 minutos, mas termina antes se você ficar Incapacitado, usar armadura pesada ou passar um turno sem atacar uma criatura hostil nem forçar uma resistência; a partir do 15º nível, Fúria Persistente muda essa manutenção.']
  },
  'Bardo': {
    primary:'Carisma', role:'Conjurador completo e suporte que inspira aliados e sabe um pouco de tudo.',
    overview:'O bardo conjura com Carisma, distribui dados de Inspiração para virar testes e perícias, e no 10º nível passa a preparar magias de qualquer lista principal. É a classe mais flexível fora de combate e um suporte forte dentro dele.',
    tools:'Três instrumentos musicais',
    multiclass:'Exige Carisma 13. Ao multiclassar para bardo: armaduras leves, uma perícia e um instrumento musical.',
    spellcasting:'Carisma conjura. Usa instrumento musical como foco. Prepara magias da lista de bardo: 4 no 1º nível, até 22 no 20º (Segredos Mágicos, no 10º nível, abre as listas de Bardo, Clérigo, Druida e Mago para as magias novas). Pode trocar uma magia preparada ao subir de nível. Truques: 2 (3 no 4º, 4 no 10º). Pode conjurar como ritual uma magia preparada com a marca de ritual.',
    notes:['Dado de Inspiração de Bardo: d6 (1º–4º), d8 (5º–9º), d10 (10º–14º) e d12 (15º–20º). Usos = modificador de Carisma (mínimo 1); voltam em descanso longo e, do 5º nível, também em descanso curto.']
  },
  'Bruxo': {
    primary:'Carisma', role:'Conjurador de pacto: poucos espaços, mas todos fortes e recuperados em descanso curto.',
    overview:'O bruxo troca serviço a um patrono por magia de pacto, invocações permanentes e arcanos místicos de alto nível. O Raio Místico e as invocações moldam o estilo: artilheiro, espadachim de pacto, familiar, grimório ou talismã.',
    tools:'Nenhuma', multiclass:'Exige Carisma 13. Ao multiclassar para bruxo: armaduras leves e armas simples.',
    spellcasting:'Carisma conjura. Usa foco arcano. Prepara magias da lista de bruxo e do patrono: 2 no 1º nível, até 15 no 20º; pode trocar uma ao subir de nível. Os espaços de pacto são poucos, todos do maior nível disponível (até 5º) e voltam em descanso curto. Truques: 2 (3 no 4º, 4 no 10º). Magias de 6º–9º nível vêm do Arcano Místico, uma de cada nível, 1×/descanso longo sem espaço.',
    notes:['Invocações Místicas conhecidas: 1 no 1º nível, 3 no 2º, 5 no 5º, 6 no 7º, 7 no 9º, 8 no 12º, 9 no 15º e 10 no 18º. Ao subir de nível, pode trocar uma invocação por outra que cumpra os requisitos.',
      'O catálogo de invocações com requisitos está na seção de escolhas da classe, abaixo.']
  },
  'Clérigo': {
    primary:'Sabedoria', role:'Conjurador divino completo: cura, proteção, dano radiante e o domínio do deus.',
    overview:'O clérigo prepara magias da lista inteira de clérigo todos os dias, canaliza o poder divino para expulsar mortos-vivos ou curar/ferir com a Centelha Divina, e segue um domínio que define seu papel — vida, luz, enganação ou guerra.',
    tools:'Nenhuma', multiclass:'Exige Sabedoria 13. Ao multiclassar para clérigo: armaduras leves e médias e escudos.',
    spellcasting:'Sabedoria conjura. Usa símbolo sagrado como foco. Prepara magias da lista completa de clérigo após descanso longo: 4 no 1º nível, até 22 no 20º (número fixo da tabela, sem somar o modificador; magias de domínio sempre preparadas não contam). Truques: 3 (4 no 4º, 5 no 10º). Pode conjurar como ritual uma magia preparada com a marca de ritual.',
    notes:['Canalizar Divindade: 2 usos no 2º nível, 3 no 6º e 4 no 18º; volta 1 uso em descanso curto e todos em descanso longo.']
  },
  'Druida': {
    primary:'Sabedoria', role:'Conjurador primal completo que vira fera e comanda a natureza.',
    overview:'O druida prepara magias da lista inteira de druida, assume Forma Selvagem para explorar e lutar, e segue um círculo ligado à lua, à terra, às estrelas ou ao mar. Controla campo, cura e se adapta ao terreno.',
    tools:'Kit de herbalismo',
    multiclass:'Exige Sabedoria 13. Ao multiclassar para druida: armaduras leves e escudos.',
    spellcasting:'Sabedoria conjura. Usa foco druídico. Prepara magias da lista completa de druida após descanso longo: 4 no 1º nível, até 22 no 20º (número fixo da tabela, sem somar o modificador; magias do círculo sempre preparadas não contam). Truques: 2 (3 no 4º, 4 no 10º). Pode conjurar como ritual uma magia preparada com a marca de ritual.',
    notes:['Forma Selvagem: 2 usos no 2º nível, 3 no 6º e 4 no 17º; volta 1 uso em descanso curto e todos em descanso longo. Formas conhecidas e ND máximo crescem com o nível (4 formas/ND 1/4 no 2º; 6/ND 1/2 no 4º; 8/ND 1 no 8º), e a forma concede PV temporários iguais ao nível de druida.']
  },
  'Feiticeiro': {
    primary:'Carisma', role:'Conjurador completo de magia inata, moldada por metamagia e pontos de feitiçaria.',
    overview:'O feiticeiro nasceu com magia no sangue: poucos truques de lista, mas metamagia para acelerar, duplicar, silenciar ou potencializar magias, e pontos de feitiçaria que viram espaços — e vice-versa. A origem define o sabor e os poderes extras.',
    tools:'Nenhuma', multiclass:'Exige Carisma 13. Multiclassar para feiticeiro não concede proficiências novas.',
    spellcasting:'Carisma conjura. Usa foco arcano. Prepara magias da lista de feiticeiro: 2 no 1º nível, até 22 no 20º; pode trocar uma ao subir de nível. Truques: 4 (5 no 4º, 6 no 10º). Não conjura rituais pela classe, salvo se a magia ou outra característica permitir.',
    notes:['Pontos de Feitiçaria = nível de feiticeiro, a partir do 2º nível; voltam em descanso longo. Criar espaço custa 2/3/5/6/7 pontos para espaços de 1º/2º/3º/4º/5º nível; converter um espaço rende pontos iguais ao nível dele.',
      'Opções de metamagia: 2 no 2º nível, mais 2 no 10º (4 no total) e mais 2 no 17º (6 no total); pode trocar uma opção ao subir de nível. O catálogo com custos está na seção de escolhas da classe, abaixo.']
  },
  'Guerreiro': {
    primary:'Força ou Destreza', role:'Mestre de armas: mais ataques, mais talentos e fôlego para continuar lutando.',
    overview:'O guerreiro é a classe marcial mais completa: estilo de luta, maestria em várias armas, Surto de Ação, até quatro ataques por ação Atacar e talentos extras nos níveis 6 e 14. A subclasse decide se ele é campeão, estrategista, cavaleiro arcano ou guerreiro psiônico.',
    tools:'Nenhuma',
    multiclass:'Exige Força 13 ou Destreza 13. Ao multiclassar para guerreiro: armaduras leves e médias, escudos e armas simples e marciais.',
    spellcasting:'Não conjura magias pela classe base (o Cavaleiro Místico conjura magias de mago).',
    notes:['Ataques na ação Atacar: 1 (1º–4º), 2 (5º–10º), 3 (11º–19º) e 4 no 20º nível.',
      'Retomar o Fôlego: 2 usos (3 no 4º, 4 no 10º), volta 1 em descanso curto e todos em descanso longo. Surto de Ação: 1 uso por descanso curto (2 usos a partir do 17º, mas só um por turno).']
  },
  'Ladino': {
    primary:'Destreza', role:'Especialista furtivo: perícias, expertise e Ataque Furtivo pesado uma vez por turno.',
    overview:'O ladino domina perícias com expertise, age na ação bônus com Ação Astuta, desvia de dano e concentra o dano no Ataque Furtivo, que pode trocar dados por efeitos como veneno, derrubar ou atordoar. A subclasse afia o estilo: assassino, ladrão, trapaceiro arcano ou faca da alma.',
    tools:'Ferramentas de ladrão',
    multiclass:'Exige Destreza 13. Ao multiclassar para ladino: armaduras leves, uma perícia e ferramentas de ladrão.',
    spellcasting:'Não conjura magias pela classe base (o Trapaceiro Arcano conjura magias de mago).',
    notes:['Ataque Furtivo: 1d6 no 1º nível e +1d6 a cada dois níveis (2d6 no 3º, 3d6 no 5º … 10d6 no 19º), uma vez por turno, com arma de acuidade ou à distância, se tiver vantagem ou um aliado seu estiver a 1,5 m do alvo sem você ter desvantagem.']
  },
  'Mago': {
    primary:'Inteligência', role:'Conjurador completo do grimório: a maior lista de magias e a escola de especialização.',
    overview:'O mago estuda magia num grimório que cresce a cada nível, prepara um conjunto diário e conjura rituais direto do livro. A escola — abjuração, adivinhação, evocação ou ilusão — define sua assinatura em combate e fora dele.',
    tools:'Nenhuma', multiclass:'Exige Inteligência 13. Multiclassar para mago não concede proficiências novas.',
    spellcasting:'Inteligência conjura. Usa foco arcano. O grimório começa com 6 magias de 1º nível e ganha 2 magias novas a cada nível de mago; prepara 4 magias no 1º nível, até 25 no 20º (número fixo da tabela), escolhidas do grimório e trocáveis após descanso longo. Truques: 3 (4 no 4º, 5 no 10º). Conjura rituais do grimório sem prepará-los. Copiar uma magia encontrada para o grimório custa tempo e ouro por nível da magia.',
    notes:['Recuperação Arcana: num descanso curto, uma vez por dia, recupera espaços gastos cuja soma de níveis seja até metade do nível de mago (arredondado para cima), sem recuperar espaço de 6º nível ou maior.']
  },
  'Monge': {
    primary:'Destreza e Sabedoria', role:'Artista marcial veloz: golpes desarmados, Foco e defesa sem armadura.',
    overview:'O monge luta sem armadura, soma Sabedoria à CA, corre cada vez mais rápido e gasta Pontos de Foco em rajadas, defesa e passos sobrenaturais. A tradição — mão aberta, sombras, elementos ou misericórdia — define o caminho.',
    tools:'Um tipo de ferramentas de artesão ou um instrumento musical',
    multiclass:'Exige Destreza 13 e Sabedoria 13. Ao multiclassar para monge: armas simples e marciais leves.',
    spellcasting:'Não conjura magias pela classe base (algumas tradições produzem efeitos mágicos com Foco).',
    notes:['Dado de Artes Marciais: d6 (1º–4º), d8 (5º–10º), d10 (11º–16º) e d12 (17º–20º). Pontos de Foco = nível de monge, voltam em descanso curto.',
      'Bônus de deslocamento sem armadura nem escudo: +3 m (2º), +4,5 m (6º), +6 m (10º), +7,5 m (14º) e +9 m (18º).']
  },
  'Paladino': {
    primary:'Força e Carisma', role:'Cavaleiro sagrado: destruição divina, cura pelas mãos e auras que protegem o grupo.',
    overview:'O paladino jura um juramento e ganha magia desde o 1º nível, Destruição Divina, Imposição de Mãos e auras que somam Carisma às resistências dos aliados próximos. É tanque, suporte e explosão de dano num alvo só.',
    tools:'Nenhuma',
    multiclass:'Exige Força 13 e Carisma 13. Ao multiclassar para paladino: armaduras leves e médias, escudos e armas simples e marciais.',
    spellcasting:'Carisma conjura. Usa símbolo sagrado como foco. Prepara magias da lista de paladino: 2 no 1º nível, até 15 no 20º (magias do juramento sempre preparadas não contam); pode trocar uma após descanso longo. Espaços de meio-conjurador desde o 1º nível. Destruição Divina fica sempre preparada e pode ser conjurada 1×/descanso longo sem gastar espaço.',
    notes:['Imposição de Mãos: reserva de PV = 5 × nível, volta em descanso longo; gastar 5 PV da reserva também remove a condição Envenenado (e, do 14º nível, outras condições com Toque Restaurador).',
      'Canalizar Divindade: 2 usos no 3º nível e 3 no 11º; volta 1 uso em descanso curto e todos em descanso longo. Aura de Proteção alcança 3 m (9 m no 18º nível).']
  },
  'Patrulheiro': {
    primary:'Destreza e Sabedoria', role:'Caçador e explorador: Marca do Caçador, magia primal e expertise em campo.',
    overview:'O patrulheiro conjura desde o 1º nível, marca a presa com Marca do Caçador gratuita várias vezes por dia, ganha expertise e estilo de luta, e segue um arquétipo de caçador, mestre das feras, andarilho feérico ou perseguidor sombrio.',
    tools:'Nenhuma',
    multiclass:'Exige Destreza 13 e Sabedoria 13. Ao multiclassar para patrulheiro: armaduras leves e médias, escudos, armas simples e marciais e uma perícia.',
    spellcasting:'Sabedoria conjura. Usa foco druídico. Prepara magias da lista de patrulheiro: 2 no 1º nível, até 15 no 20º (magias do arquétipo sempre preparadas não contam); pode trocar uma após descanso longo. Espaços de meio-conjurador desde o 1º nível. Marca do Caçador fica sempre preparada e pode ser conjurada sem espaço um número de vezes igual ao bônus de proficiência por descanso longo.',
    notes:['No 2º nível, em vez do Estilo de Luta, pode escolher Druidismo: aprende dois truques de druida (Sabedoria conjura).']
  },
};

// Espaços de magia por nível de classe (1–20), como no servidor.
const CLASS_SLOT_TABLE = {
  full: [[2],[3],[4,2],[4,3],[4,3,2],[4,3,3],[4,3,3,1],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2,1],[4,3,3,3,2,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1,1],[4,3,3,3,3,1,1,1,1],[4,3,3,3,3,2,1,1,1],[4,3,3,3,3,2,2,1,1]],
  half: [[2],[2],[3],[3],[4,2],[4,2],[4,3],[4,3],[4,3,2],[4,3,2],[4,3,3],[4,3,3],[4,3,3,1],[4,3,3,1],[4,3,3,2],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2]],
  artificer: [[2],[2],[3],[3],[4,2],[4,2],[4,3],[4,3],[4,3,2],[4,3,2],[4,3,3],[4,3,3],[4,3,3,1],[4,3,3,1],[4,3,3,2],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2]],
  pact: [[1],[2],[2],[2],[2],[2],[2],[2],[2],[2],[3],[3],[3],[3],[3],[3],[4],[4],[4],[4]],
};
function classSlotsText(cls, level) {
  const c = (typeof RULES !== 'undefined' && RULES.CLASSES[cls]) || {};
  if (!c.cast) return '—';
  const kind = cls === 'Artífice' ? 'artificer' : c.cast.type;
  const row = CLASS_SLOT_TABLE[kind][level - 1] || [];
  if (kind === 'pact') return row[0] + ' espaço(s) de ' + Math.min(5, Math.ceil(level / 2)) + 'º nível (pacto)';
  return row.map((n, i) => n + '×' + (i + 1) + 'º').join(' · ');
}
// Escala numérica que não é recurso contador (dados, bônus, contagens).
function classScalingText(cls, level) {
  const prof = 2 + Math.floor((level - 1) / 4);
  switch (cls) {
    case 'Bárbaro': return 'Fúria: dano +' + (level >= 16 ? 4 : level >= 9 ? 3 : 2) + ' · maestria em ' + (level >= 10 ? 4 : level >= 4 ? 3 : 2) + ' armas';
    case 'Bardo': return 'Inspiração: d' + (level >= 15 ? 12 : level >= 10 ? 10 : level >= 5 ? 8 : 6);
    case 'Bruxo': return 'Invocações: ' + (level >= 18 ? 10 : level >= 15 ? 9 : level >= 12 ? 8 : level >= 9 ? 7 : level >= 7 ? 6 : level >= 5 ? 5 : level >= 2 ? 3 : 1);
    case 'Clérigo': return level >= 5 ? 'Queimar Mortos-Vivos: dano radiante = modificador de Sabedoria em d8' : '—';
    case 'Druida': return level >= 2 ? 'Forma Selvagem: ' + (level >= 8 ? '8 formas, ND até 1' : level >= 4 ? '6 formas, ND até 1/2' : '4 formas, ND até 1/4') : '—';
    case 'Feiticeiro': return level >= 2 ? 'Metamagia: ' + (level >= 17 ? 6 : level >= 10 ? 4 : 2) + ' opções' : '—';
    case 'Guerreiro': return 'Ataques: ' + (level >= 20 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1) + ' · maestria em ' + (level >= 16 ? 6 : level >= 10 ? 5 : level >= 4 ? 4 : 3) + ' armas';
    case 'Ladino': return 'Ataque Furtivo: ' + Math.ceil(level / 2) + 'd6';
    case 'Mago': return 'Grimório: ' + (6 + 2 * (level - 1)) + ' magias (mínimo)';
    case 'Monge': return 'Artes Marciais: d' + (level >= 17 ? 12 : level >= 11 ? 10 : level >= 5 ? 8 : 6) + (level >= 2 ? ' · deslocamento +' + String(level >= 18 ? 9 : level >= 14 ? 7.5 : level >= 10 ? 6 : level >= 6 ? 4.5 : 3).replace('.', ',') + ' m' : '');
    case 'Paladino': return 'Aura: ' + (level >= 18 ? '9 m' : level >= 6 ? '3 m' : '—') + ' · maestria em 2 armas';
    case 'Patrulheiro': return 'Marca do Caçador grátis: ' + prof + '×/descanso longo · maestria em 2 armas';
    case 'Artífice': return level >= 2 ? 'Planos conhecidos: ' + (level >= 18 ? 8 : level >= 14 ? 7 : level >= 10 ? 6 : level >= 6 ? 5 : 4) + ' · sintonias: ' + (level >= 18 ? 6 : level >= 14 ? 5 : level >= 10 ? 4 : 3) : '—';
    default: return '—';
  }
}

// Subclasses: [classe, subclasse, visão geral, magias sempre preparadas, {nível:[[nome, resumo]]}]
const SUBCLASS_ROWS = [
['Artífice','Alquimista','Mistura elixires experimentais que curam, protegem e transformam aliados, e reforça cura e dano ácido/veneno com suprimentos de alquimista.','3º: Palavra Curativa, Raio de Enfraquecimento (ray of sickness) · 5º: Esfera Flamejante, Flecha Ácida de Melf · 9º: Forma Gasosa, Palavra Curativa em Massa · 13º: Praga (blight), Proteção contra a Morte · 17º: Névoa Mortal, Reviver os Mortos',{
 3:[['Ferramentas do Ofício','Proficiência com suprimentos de alquimista; se já tiver, proficiência com outro tipo de ferramentas de artesão.'],
    ['Elixir Experimental','Ao fim de um descanso longo, cria grátis um elixir mágico em frasco vazio (role 1d6 para o efeito: cura 2d4+Inteligência; +3 m de deslocamento por 1 hora; +1 na CA por 10 minutos; +1d4 em jogadas de ataque e resistências por 1 minuto; voo de 3 m por 10 minutos; ou Alterar-se). Pode criar elixires extras gastando espaços de magia, escolhendo o efeito. Quem bebe usa uma ação; o elixir perde a magia ao fim do próximo descanso longo.']],
 5:[['Sábio Alquímico','Com suprimentos de alquimista como foco, soma o modificador de Inteligência a uma jogada de cura ou de dano ácido/veneno de uma magia de artífice.']],
 9:[['Reagentes Restauradores','Quem bebe seu Elixir Experimental também ganha PV temporários iguais a 2d6 + Inteligência. Além disso, conjura Restauração Menor sem espaço nem componentes um número de vezes igual ao modificador de Inteligência por descanso longo.']],
 15:[['Mestre Químico','Resistência a dano ácido e veneno e imunidade à condição Envenenado. Conjura Restauração Maior e Cura Completa (heal), cada uma 1×/descanso longo sem espaço, desde que tenha suprimentos de alquimista.']]}],
['Artífice','Armeiro','Veste uma armadura arcana que vira arma e defesa: modelo Guardião para proteger e provocar, ou Infiltrador para furtividade e tiros de relâmpago.','3º: Mísseis Mágicos, Onda Trovejante · 5º: Imagem Espelhada, Despedaçar · 9º: Padrão Hipnótico, Relâmpago · 13º: Escudo de Fogo, Invisibilidade Maior · 17º: Passar pela Parede, Muralha de Força',{
 3:[['Ferramentas do Ofício','Proficiência com ferramentas de ferreiro; se já tiver, outro tipo de ferramentas de artesão.'],
    ['Armadura Arcana','Como ação, transforma uma armadura que esteja vestindo em armadura arcana: ela ignora requisito de Força, pode ser vestida/removida como ação, não pode ser removida contra sua vontade, serve de foco de conjuração e cobre membros perdidos. Só uma por vez; volta ao normal se você morrer ou criar outra.'],
    ['Modelo de Armadura','Escolha após descanso longo. Guardião: manoplas trovejantes (arma simples corpo a corpo, 1d8 trovejante + Inteligência; quem você acerta tem desvantagem para atacar outros até seu próximo turno) e Campo Defensivo (ação bônus: PV temporários iguais ao nível, usos = proficiência por descanso longo). Infiltrador: lançador de relâmpagos (arma simples à distância 27/90 m, 1d6 elétrico + Inteligência; uma vez por turno, +1d6 elétrico num acerto), +1,5 m de deslocamento e vantagem em Furtividade.']],
 5:[['Ataque Extra','Dois ataques ao usar a ação Atacar.']],
 9:[['Modificações de Armadura','Pode aplicar planos de item replicável separadamente na armadura arcana e em cada parte dela (peito, botas, elmo e arma especial), e o número de itens replicados ativos aumenta em 2 se forem partes da armadura.']],
 15:[['Armadura Aperfeiçoada','Guardião: reação para atrair uma criatura Grande ou menor a até 9 m para um espaço a 1,5 m de você e atacá-la com as manoplas (usos = proficiência por descanso longo). Infiltrador: criaturas que sofrem o dano elétrico extra do lançador têm desvantagem na próxima jogada de ataque até seu próximo turno.']]}],
['Artífice','Artilheiro','Monta um canhão místico que atira força, lança chamas ou protege aliados, e canaliza magias por uma arma arcana.','3º: Escudo Arcano, Onda Trovejante · 5º: Raio Ardente, Despedaçar · 9º: Bola de Fogo, Muralha de Vento · 13º: Tempestade de Gelo, Muralha de Fogo · 17º: Cone de Frio, Muralha de Força',{
 3:[['Ferramentas do Ofício','Proficiência com ferramentas de entalhador; se já tiver, outro tipo de ferramentas de artesão.'],
    ['Canhão Místico','Com ferramentas de entalhador ou de ferreiro, cria um canhão Pequeno ou Minúsculo (CA 18, PV = 5 × nível) em espaço desocupado a até 1,5 m, 1× grátis por descanso longo (extras gastando espaço de magia). Dura 1 hora ou até você criar outro ou desmontá-lo. Ele anda 4,5 m com sua ação bônus e, ao ser criado e com sua ação bônus, dispara um efeito: Balista de Força (ataque de magia, 2d8 de força e empurra 1,5 m), Lança-Chamas (cone de 4,5 m, resistência de Destreza ou 2d8 de fogo) ou Protetor (PV temporários 1d8 + Inteligência para você e aliados a até 3 m).']],
 5:[['Arma Arcana','Com ferramentas de entalhador, transforma uma varinha, cajado ou haste em foco arcano: soma 1d8 a uma jogada de dano de uma magia de artífice conjurada com ela.']],
 9:[['Canhão Explosivo','O dano do canhão aumenta em 1d8. Como ação, pode detonar o canhão: cada criatura a até 6 m faz resistência de Destreza ou sofre 3d8 de força (metade se passar); o canhão é destruído.']],
 15:[['Posição Fortificada','Você e aliados a até 3 m do canhão têm meia cobertura. Pode manter dois canhões ao mesmo tempo e disparar os dois com a mesma ação bônus.']]}],
['Artífice','Ferreiro de Batalha','Luta ao lado de um companheiro de aço, usa Inteligência com armas mágicas e conserta aliados e construtos no meio da batalha.','3º: Heroísmo, Escudo Arcano · 5º: Destruição Cintilante, Vínculo de Proteção · 9º: Aura de Vitalidade, Chuva de Flechas (conjure barrage) · 13º: Aura de Pureza, Escudo de Fogo · 17º: Destruição Banidora, Curar Ferimentos em Massa',{
 3:[['Ferramentas do Ofício','Proficiência com ferramentas de ferreiro; se já tiver, outro tipo de ferramentas de artesão.'],
    ['Pronto para a Batalha','Proficiência com armas marciais. Ao atacar com uma arma mágica, pode usar Inteligência em vez de Força ou Destreza nas jogadas de ataque e dano.'],
    ['Defensor de Aço','Cria um companheiro construto Médio (CA 15, PV = 2 + Inteligência + 5 × nível) que age no seu turno: move-se e usa a reação Deflexão para impor desvantagem num ataque contra outra criatura a até 1,5 m dele. Com sua ação bônus, comanda-o a atacar (1d8 + proficiência de força), Disparar, Desengajar, Ajudar ou Esconder; sem comando, ele só se esquiva. Consertar (mending) nele restaura 2d6 PV. Se cair, pode recriá-lo gastando um espaço de magia ao fim de um descanso longo.']],
 5:[['Ataque Extra','Dois ataques ao usar a ação Atacar.']],
 9:[['Pulso Arcano','Quando você ou o Defensor de Aço acerta um ataque com arma mágica, ou quando uma criatura a até 9 m é curada por sua magia, pode gastar a reação para causar 2d6 de força extra no alvo ou restaurar 2d6 PV na criatura curada. Usos = modificador de Inteligência por descanso longo.']],
 15:[['Defensor Aprimorado','O dano do Pulso Arcano e a cura dele sobem para 4d6. O Defensor de Aço ganha +2 na CA, e a reação Deflexão também causa dano de força igual a 1d4 + Inteligência no atacante.']]}],
['Bárbaro','Berserker','Fúria frenética que pune quem o acerta e apavora quem o enfrenta.','',{
 3:[['Frenesi','Se usar Ataque Imprudente enquanto a Fúria estiver ativa, o primeiro alvo que você acertar num turno com ataque corpo a corpo com Força sofre dano extra: role um número de d6 igual ao seu bônus de dano de Fúria e some.'],
    ],
 6:[['Fúria Inabalável','Imune às condições Enfeitiçado e Amedrontado enquanto a Fúria estiver ativa; se já estiver sob uma delas ao entrar em Fúria, o efeito termina.']],
 10:[['Retaliação','Reação: quando uma criatura a até 1,5 m causa dano a você, faça um ataque corpo a corpo com arma contra ela.']],
 14:[['Presença Intimidante','Ação: cada criatura escolhida a até 9 m que possa ver/ouvir você faz resistência de Sabedoria (CD 8 + Força + proficiência) ou fica Amedrontada por 1 minuto, repetindo no fim de cada turno dela e sempre que sofrer dano. 1×/descanso longo, ou gastando um uso de Fúria para usar de novo.']]}],
['Bárbaro','Coração Selvagem','Espíritos animais mudam os dons da Fúria a cada ativação: urso, águia ou lobo, e depois falcão, leão ou carneiro.','',{
 3:[['Orador Animal','Conjura Sentir Feras (beast sense) e Falar com Animais como rituais.'],
    ['Fúria da Natureza','Ao entrar em Fúria, escolha um espírito. Urso: resistência a todo dano exceto psíquico. Águia: Disparada e Desengajar como parte da ação bônus de entrar em Fúria e, enquanto ela durar, ação bônus para Disparada ou Desengajar. Lobo: aliados têm vantagem em ataques corpo a corpo contra inimigos a até 1,5 m de você.']],
 6:[['Aspecto da Natureza','Escolha um dom (pode trocar ao subir de nível de bárbaro). Coruja: visão no escuro de 36 m. Pantera: deslocamento de escalada igual ao seu deslocamento. Salmão: deslocamento de natação igual ao seu deslocamento.']],
 10:[['Orador da Natureza','Conjura Comunhão com a Natureza como ritual.']],
 14:[['Poder da Natureza','Ao entrar em Fúria, escolha também um destes espíritos. Falcão: deslocamento de voo igual ao seu deslocamento, se não usar armadura pesada. Leão: inimigos a até 1,5 m têm desvantagem em ataques contra alvos que não sejam você (ou outro leão). Carneiro: ao acertar um ataque corpo a corpo, pode deixar o alvo Grande ou menor Caído.']]}],
['Bárbaro','Árvore do Mundo','Raízes e galhos cósmicos que dão PV temporários, puxam inimigos, estendem o alcance e abrem portais.','',{
 3:[['Vitalidade da Árvore','Ao entrar em Fúria, ganha PV temporários iguais ao nível de bárbaro. No início de cada turno seu enquanto a Fúria durar, pode dar PV temporários iguais a um dado de dano de Fúria (d6s conforme o bônus) a um aliado a até 3 m.']],
 6:[['Galhos da Árvore','Reação: quando uma criatura que você vê começa o turno a até 9 m, ela faz resistência de Força (CD 8 + Força + proficiência) ou é teleportada para um espaço desocupado a até 1,5 m de você e o deslocamento dela vira 0 até o fim do turno.']],
 10:[['Raízes Esmagadoras','Durante a Fúria, seu alcance corpo a corpo aumenta em 3 m. Ao acertar com arma corpo a corpo pesada ou versátil, pode empurrar o alvo 3 m ou deixá-lo Caído.']],
 14:[['Viajar pela Árvore','Ao entrar em Fúria e como ação bônus durante ela, teleporta-se até 18 m para um espaço visível desocupado. 1×/descanso longo, pode levar até seis aliados voluntários a até 3 m, teleportando o grupo até 45 m.']]}],
['Bárbaro','Fanático','Fúria divina a serviço de um deus ou causa: dano radiante/necrótico, cura guardada e difícil de manter morto.','',{
 3:[['Fúria Divina','Uma vez por turno, o primeiro alvo que você acertar com ataque com arma ou desarmado enquanto a Fúria estiver ativa sofre dano extra radiante ou necrótico (escolha ao entrar em Fúria) igual a 1d6 + metade do nível de bárbaro.'],
    ['Guerreiro dos Deuses','Você tem uma reserva de dados de cura: quatro d12. Como ação bônus, gaste dados da reserva e recupere PV iguais à soma. A reserva volta em descanso longo e ganha um dado extra em certos níveis.']],
 6:[['Foco Fanático','Uma vez por Fúria, ao falhar num teste de resistência, pode refazê-lo com bônus igual ao seu bônus de dano de Fúria.']],
 10:[['Presença Zelosa','Ação bônus: um grito de batalha dá vantagem em jogadas de ataque e resistências até o início do seu próximo turno para até dez criaturas escolhidas a até 18 m. 1×/descanso longo, ou gastando um uso de Fúria.']],
 14:[['Fúria dos Deuses','Ao entrar em Fúria, assume forma divina por 1 minuto ou até cair a 0 PV: voo de 9 m com pairar, resistência a dano necrótico, psíquico e radiante, e uma vez por turno, ao acertar um ataque, pode forçar resistência de Sabedoria ou o alvo sofre 2d12 de dano necrótico ou radiante e fica Amedrontado até o próximo turno dele. 1×/descanso longo.']]}],
['Bardo','Dança','Graça marcial: CA sem armadura com Carisma, golpes desarmados ágeis e passos que movem aliados.','',{
 3:[['Passos Deslumbrantes','Sem armadura nem escudo: CA = 10 + Destreza + Carisma. Seus ataques desarmados podem usar Destreza, causam dano igual ao dado de Inspiração de Bardo + Destreza, e ao gastar um uso de Inspiração de Bardo como parte de uma ação, ação bônus ou reação, pode fazer um ataque desarmado como parte dela.']],
 6:[['Movimento Inspirador','Reação, gastando um uso de Inspiração de Bardo: quando um inimigo termina o turno a até 1,5 m de você, você se move até metade do deslocamento sem provocar ataques de oportunidade, e um aliado a até 9 m também pode se mover até metade do deslocamento dele do mesmo jeito.'],
    ['Movimento Coordenado','Ao rolar Iniciativa, pode gastar um uso de Inspiração de Bardo e somar o dado rolado à sua Iniciativa e à de aliados escolhidos a até 9 m.']],
 14:[['Evasão Liderada','Quando você ou um aliado a até 1,5 m é forçado a uma resistência de Destreza por efeito que causa metade do dano em sucesso, quem passar não sofre dano e quem falhar sofre metade. Não funciona Incapacitado.']]}],
['Bardo','Conhecimento','Sabe de tudo um pouco: perícias extras, palavras que cortam o acerto inimigo e segredos de outras listas.','',{
 3:[['Proficiências Bônus','Proficiência em três perícias à escolha.'],
    ['Palavras Cortantes','Reação, gastando um uso de Inspiração de Bardo: quando uma criatura que você vê a até 18 m faz jogada de ataque, teste de atributo ou de dano, subtraia o dado de Inspiração do resultado. Não afeta criatura imune a Enfeitiçado.']],
 6:[['Descobertas Mágicas','Aprende duas magias de qualquer lista (Bardo, Clérigo, Druida ou Mago) de nível que possa conjurar; elas contam como magias de bardo preparadas e podem ser trocadas ao subir de nível.']],
 14:[['Perícia Inigualável','Ao fazer um teste de atributo ou de perícia e falhar, pode gastar um uso de Inspiração de Bardo e somar o dado ao resultado, podendo transformar em sucesso.']]}],
['Bardo','Glamour','Encanto feérico que inspira, protege com PV temporários e comanda a plateia.','',{
 3:[['Magia Glamourosa','Sempre tem Enfeitiçar Pessoa e Imagem Espelhada preparadas. Uma vez por descanso longo, pode conjurar Enfeitiçar Pessoa sem gastar espaço.'],
    ['Manto de Inspiração','Ação bônus, gastando um uso de Inspiração de Bardo: você e aliados escolhidos a até 18 m (até o modificador de Carisma) ganham PV temporários (5 no 3º nível, subindo com o nível: 8, 11, 14) e podem se mover até o deslocamento sem provocar ataques de oportunidade.']],
 6:[['Manto de Majestade','Ação bônus: por 1 minuto (concentração), assume presença majestosa e pode conjurar Comando como ação bônus sem gastar espaço a cada turno. 1×/descanso longo, ou gastando um espaço de magia de 3º nível ou maior.']],
 14:[['Majestade Inquebrável','Ação bônus: por 1 minuto ou até ficar Incapacitado, presença defensiva — quem atacar você pela primeira vez em cada turno faz resistência de Carisma contra sua CD de magia ou deve escolher outro alvo ou perder o ataque. 1×/descanso curto ou longo.']]}],
['Bardo','Valor','Bardo de guerra: armas marciais, armadura média, escudo, ataque extra e inspiração que vira dano ou CA.','',{
 3:[['Treinamento de Combate','Proficiência com armas marciais, armaduras médias e escudos. Pode usar uma arma simples ou marcial como foco de conjuração.'],
    ['Inspiração de Combate','Quem tem seu dado de Inspiração de Bardo pode somá-lo a uma jogada de dano de arma, ou usar a reação para somá-lo à CA contra um ataque.']],
 6:[['Ataque Extra','Dois ataques ao usar a ação Atacar; um deles pode ser trocado pela conjuração de um truque de bardo com tempo de conjuração de uma ação.']],
 14:[['Magia de Batalha','Ao usar a ação Magia para conjurar uma magia de bardo, pode fazer um ataque com arma como ação bônus.']]}],
['Bruxo','Arquifada','Pacto com uma fada poderosa: passo nebuloso reforçado, encanto e ilusão.','Sempre preparadas conforme o nível de pacto: Acalmar Emoções, Fogo Feérico, Passo Nebuloso, Força Fantasmagórica · depois Piscar, Crescer Plantas · Dominar Fera, Invisibilidade Maior · Dominar Pessoa, Semelhança (seeming)',{
 3:[['Passos Feéricos','Sempre tem Passo Nebuloso preparado e pode conjurá-lo sem espaço um número de vezes igual ao modificador de Carisma por descanso longo. Ao conjurá-lo, escolha um efeito extra: Passo Refrescante (você ou um aliado a até 3 m ganha PV temporários iguais a 1d10 + Carisma) ou Passo Tentador (criaturas escolhidas a até 1,5 m do espaço que você deixou fazem resistência de Sabedoria ou ficam Enfeitiçadas por você até o início do seu próximo turno).']],
 6:[['Fuga Nebulosa','Reação ao sofrer dano: conjura Passo Nebuloso sem espaço e ganha o efeito extra de Passo Refrescante ou Tentador. 1×/descanso longo.']],
 10:[['Defesas Sedutoras','Imune a Enfeitiçado. Reação, quando uma criatura a até 18 m acerta você: ela faz resistência de Sabedoria ou o dano é reduzido à metade e ela fica Enfeitiçada por você até o início do próximo turno dela. 1×/descanso curto ou longo.']],
 14:[['Magia Sedutora','Ao conjurar uma magia de Encantamento ou Ilusão com espaço, pode conjurar outra magia de Encantamento ou Ilusão de 1º ou 2º nível sem gastar espaço, como parte da mesma ação.']]}],
['Bruxo','Celestial','Pacto com um ser celestial: luz curativa, dano radiante e resistência a fogo e radiante.','Sempre preparadas conforme o nível de pacto: Auxílio, Curar Ferimentos, Disparo Guia, Restauração Menor · depois Luz do Dia, Revivificar · Guardião da Fé, Muralha de Fogo · Restauração Maior, Convocar Celestial',{
 3:[['Luz Curativa','Reserva de dados de cura: 1 + nível de bruxo em d6. Como ação bônus, gaste até o modificador de Carisma em dados para curar uma criatura a até 18 m pela soma. A reserva volta em descanso longo.'],
    ['Truques Celestiais','Aprende os truques Luz e Chama Sagrada.']],
 6:[['Alma Radiante','Resistência a dano radiante. Uma vez por turno, ao conjurar uma magia que causa dano de fogo ou radiante, soma o modificador de Carisma ao dano contra um alvo.']],
 10:[['Resiliência Celestial','Ao fim de um descanso curto ou longo, você e até cinco aliados escolhidos ganham PV temporários iguais ao nível de bruxo + modificador de Carisma.']],
 14:[['Vingança Ardente','Reação ao fazer uma resistência contra morte ou ao ver um aliado a até 18 m fazê-la: levanta com metade dos PV máximos, encerra condições que o derrubaram e causa 2d8 + Carisma de dano radiante a inimigos escolhidos a até 9 m, cegando-os até o fim do turno. 1×/descanso longo.']]}],
['Bruxo','Ínfero','Pacto com um diabo dos Nove Infernos: fogo, PV temporários ao derrubar inimigos e sorte sombria.','Sempre preparadas conforme o nível de pacto: Mãos Flamejantes, Comando, Raio Ardente, Sugestão · depois Bola de Fogo, Névoa Fétida · Escudo de Fogo, Muralha de Fogo · Missão (geas), Praga de Insetos',{
 3:[['Bênção do Sombrio','Ao reduzir uma criatura hostil a 0 PV, ou quando alguém reduz uma criatura a até 3 m de você a 0 PV, ganha PV temporários iguais ao modificador de Carisma + nível de bruxo (mínimo 1).']],
 6:[['Sorte do Próprio Sombrio','Ao fazer um teste de atributo ou resistência, soma 1d10 ao resultado depois de rolar, podendo transformar em sucesso. 1×/descanso curto ou longo.']],
 10:[['Resiliência Ínfera','Resistência a dano de fogo. Ao fim de um descanso curto ou longo, pode escolher outro tipo de dano (exceto força) e ganhar resistência a ele até o próximo descanso.']],
 14:[['Arremessar ao Inferno','Ao acertar uma criatura com um ataque, pode bani-la instantaneamente pelos planos inferiores: ela some, fica Incapacitada e, no fim do seu próximo turno, volta ao espaço (ou ao mais próximo) sofrendo 8d10 de dano psíquico se não for um ínfero. 1×/descanso longo, ou gastando um espaço de pacto para usar de novo.']]}],
['Bruxo','Grande Antigo','Pacto com uma entidade cósmica: telepatia, truques psíquicos e horror que quebra mentes.','Sempre preparadas conforme o nível de pacto: Detectar Pensamentos, Sussurros Dissonantes, Riso Histérico, Força Fantasmagórica · depois Clarividência, Fome de Hadar · Confusão, Convocar Aberração · Modificar Memória, Telecinesia',{
 3:[['Magia Psíquica','Ao conjurar uma magia de bruxo que causa dano, pode trocar o tipo de dano para psíquico.'],
    ['Mente Despertada','Telepatia com criaturas a até 9 m que conheçam um idioma; pode abrir a conexão como ação bônus e ela dura até você encerrar ou reabrir com outra.']],
 6:[['Defesas Entrópicas','Reação, quando uma criatura acerta você: impõe desvantagem na jogada; se ela errar por isso, seu próximo ataque contra ela até o fim do seu próximo turno tem vantagem. 1×/descanso curto ou longo.']],
 10:[['Escudo Mental','Pensamentos ilegíveis por telepatia ou magia sem sua permissão, resistência a dano psíquico e, quando uma criatura causa dano psíquico a você, ela sofre a mesma quantidade.']],
 14:[['Criar Servo','Ação: toca um humanoide Incapacitado e o infecta com magia alienígena. Ele fica Enfeitiçado por você até você usar esta característica de novo ou ele ser alvo de Remover Maldição; enquanto isso, vocês têm telepatia a qualquer distância no mesmo plano. 1×/descanso longo, ou gastando um espaço de pacto para usar de novo.']]}],
['Clérigo','Vida','O curandeiro supremo: curas ampliadas, preservação da vida e armadura pesada.','Sempre preparadas: 3º Auxílio, Bênção, Curar Ferimentos, Restauração Menor · 5º Palavra Curativa em Massa, Revivificar · 7º Aura de Vida, Proteção contra a Morte · 9º Restauração Maior, Curar Ferimentos em Massa',{
 3:[['Discípulo da Vida','Magias de cura restauram PV extras iguais a 2 + nível do espaço usado.'],
    ['Preservar a Vida','Canalizar Divindade: ação, restaura PV iguais a 5 × nível de clérigo, divididos entre criaturas feridas a até 9 m, sem curar ninguém acima de metade do PV máximo.'],
    ['Proficiência Bônus','Proficiência com armaduras pesadas.']],
 6:[['Curandeiro Abençoado','Ao conjurar uma magia com espaço que restaura PV a outra criatura, você também recupera PV iguais a 2 + nível do espaço.']],
 17:[['Cura Suprema','Em vez de rolar dados de cura de magias ou de Canalizar Divindade, usa o valor máximo de cada dado.']]}],
['Clérigo','Luz','Fogo e clarão: labareda que impõe desvantagem, queima mortos-vivos e vira coroa de luz.','Sempre preparadas: 3º Mãos Flamejantes, Fogo Feérico, Raio Ardente, Ver Invisibilidade · 5º Luz do Dia, Bola de Fogo · 7º Olho Arcano, Muralha de Fogo · 9º Coluna de Chamas, Vidência',{
 3:[['Labareda Protetora','Reação, quando uma criatura a até 9 m que você vê ataca: impõe desvantagem na jogada com um clarão de luz. Usos = modificador de Sabedoria por descanso longo.'],
    ['Truque Bônus','Aprende o truque Luz.']],
 6:[['Labareda Aprimorada','Labareda Protetora também pode proteger um aliado a até 9 m e seus usos voltam em descanso curto.']],
 17:[['Coroa de Luz','Ação: por 1 minuto ou até dissipar, emite luz plena em 18 m e penumbra por mais 9 m; inimigos na luz plena têm desvantagem em resistências contra magias de fogo ou radiante suas. 1×/descanso longo, ou gastando um espaço de magia de 5º nível ou maior.']]}],
['Clérigo','Enganação','Deus trapaceiro: bênção furtiva, duplicata ilusória e truques que somem com o clérigo.','Sempre preparadas: 3º Enfeitiçar Pessoa, Disfarçar-se, Invisibilidade, Passar sem Rastro · 5º Padrão Hipnótico, Indetectável · 7º Confusão, Porta Dimensional · 9º Dominar Pessoa, Modificar Memória',{
 3:[['Bênção do Trapaceiro','Ação: toca uma criatura voluntária (ou você) e ela ganha vantagem em Furtividade por 1 hora ou até você usar de novo.'],
    ['Invocar Duplicata','Canalizar Divindade: ação bônus, cria uma duplicata ilusória perfeita num espaço a até 9 m por 1 minuto (concentração). Pode mover a duplicata até 9 m com ação bônus, conjurar magias como se estivesse no espaço dela e, se você e ela estiverem a até 1,5 m de um alvo, seus ataques contra ele têm vantagem.']],
 6:[['Transposição do Trapaceiro','Ao usar Invocar Duplicata, pode trocar de lugar com a duplicata ao criá-la e com sua ação bônus enquanto ela durar.']],
 17:[['Duplicata Aprimorada','Ao criar a duplicata, pode criar até quatro cópias a até 9 m; move todas com a mesma ação bônus, mas cada uma precisa ficar a até 9 m de você.']]}],
['Clérigo','Guerra','Fé em batalha: ataques guiados pelo deus, armas abençoadas e presença que vira a luta.','Sempre preparadas: 3º Disparo Guia, Arma Mágica, Escudo da Fé, Arma Espiritual · 5º Manto do Cruzado, Espíritos Guardiões · 7º Escudo de Fogo, Movimentação Livre · 9º Segurar Monstro, Golpe do Vento de Aço (steel wind strike)',{
 3:[['Sacerdote da Guerra','Proficiência com armas marciais e armaduras pesadas. Como ação bônus, faz um ataque com arma, um número de vezes igual ao modificador de Sabedoria por descanso longo.'],
    ['Ataque Guiado','Canalizar Divindade: ao fazer uma jogada de ataque e errar, soma +10 ao resultado, podendo transformar em acerto.']],
 6:[['Bênção do Deus da Guerra','Canalizar Divindade: reação, quando uma criatura a até 9 m faz uma jogada de ataque, soma +10 ao resultado dela.']],
 17:[['Avatar da Batalha','Resistência a dano de concussão, cortante e perfurante.']]}],
['Druida','Lua','Forma Selvagem de combate: feras poderosas, garras lunares e forma elemental.','',{
 3:[['Formas do Círculo','Forma Selvagem aceita formas de ND até um terço do nível de druida (arredondado para baixo), sem limite de natação/voo da forma. PV temporários da forma = 3 × nível de druida. CA da forma pode ser 13 + Sabedoria, se maior.'],
    ['Magias do Círculo','Sempre tem Curar Ferimentos preparada e pode conjurá-la em Forma Selvagem gastando um uso de Forma Selvagem em vez de espaço.']],
 6:[['Golpes Lunares','Ataques na forma de fera causam dano radiante extra igual a 1d8 uma vez por turno e contam como mágicos.'],
    ['Formas Aprimoradas','Formas conhecidas aumentam e pode assumir formas com deslocamento de voo a partir do nível indicado pela Forma Selvagem.']],
 10:[['Passos Lunares','Ação bônus: teleporta-se até 9 m para um espaço visível desocupado e ganha vantagem na próxima jogada de ataque corpo a corpo neste turno. Usos = modificador de Sabedoria por descanso longo, ou gastando espaço de magia de 2º nível ou maior.']],
 14:[['Forma Lunar','Sempre tem Raio Lunar (moonbeam) preparado e pode conjurá-lo em Forma Selvagem. Ao conjurá-lo, pode trocar o dano para radiante e o feixe pode se mover com você. ']]}],
['Druida','Terra','Magia ligada ao terreno escolhido: magias extras do bioma e recuperação de espaços.','Magias do terreno (escolha árido, costeiro, polar, temperado ou tropical ao preparar): Árido — Desfocar, Mãos Flamejantes, Raio de Fogo; Bola de Fogo; Praga; Muralha de Pedra. Costeiro — Imagem Espelhada, Passo Nebuloso, Raio de Gelo; Respirar na Água; Controlar Água; Convocar Elemental. Polar — Névoa Obscurecente, Segurar Pessoa, Raio de Gelo; Tempestade de Granizo; Tempestade de Gelo; Cone de Frio. Temperado — Passo Nebuloso, Toque Chocante, Sono; Relâmpago; Movimentação Livre; Passo Arbóreo. Tropical — Jato Ácido, Raio de Enfraquecimento, Teia; Névoa Fétida; Polimorfia; Praga de Insetos.',{
 3:[['Magias do Círculo','Escolha um terreno (árido, costeiro, polar, temperado ou tropical) ao preparar magias: as magias daquele terreno ficam sempre preparadas conforme o nível, sem contar no limite de preparadas. Pode trocar o terreno a cada descanso longo.']],
 6:[['Recuperação Natural','Num descanso curto, recupera espaços de magia gastos cuja soma de níveis seja até metade do nível de druida (arredondado para cima), sem recuperar espaço de 6º nível ou maior. 1×/descanso longo.']],
 10:[['Proteção da Natureza','Imune a Envenenado e resistência a um tipo de dano ligado ao terreno escolhido (árido: fogo; costeiro: elétrico; polar: frio; temperado: elétrico; tropical: veneno).']],
 14:[['Santuário da Natureza','Ação, gastando um uso de Forma Selvagem: por 1 minuto, espíritos da natureza protegem uma esfera de 4,5 m ao seu redor; inimigos que atacam criaturas dentro dela fazem resistência de Sabedoria ou devem escolher outro alvo, e aliados dentro dela recuperam PV no início dos turnos deles.']]}],
['Druida','Estrelas','Constelações que guiam cura, dano e concentração: arqueiro, cálice ou dragão.','',{
 3:[['Mapa Estelar','Cria um mapa estelar que serve de foco druídico. Aprende o truque Orientação e sempre tem Raio Guia preparado, conjurável sem espaço um número de vezes igual ao modificador de Sabedoria por descanso longo.'],
    ['Forma Estrelada','Ao usar Forma Selvagem, em vez de virar fera, assume forma estrelada por 10 minutos e escolhe uma constelação: Arqueiro (ação bônus: ataque de magia luminoso a 18 m, 1d8 + Sabedoria radiante), Cálice (ao conjurar magia de cura com espaço, outra criatura a até 9 m recupera 1d8 + Sabedoria) ou Dragão (testes de Inteligência/Sabedoria e concentração abaixo de 10 viram 10; no 10º nível, voo).']],
 6:[['Presságio Cósmico','Ao fim de um descanso longo, role um dado: par = presságio de prosperidade (reação: soma 1d6 a um teste de d20 de criatura a até 9 m), ímpar = presságio de desgraça (subtrai 1d6). Usos = modificador de Sabedoria por descanso longo.']],
 10:[['Constelações Cintilantes','O dano/cura da forma estrelada sobe para 2d8 + Sabedoria. A constelação Dragão ganha voo de 6 m e pairar. Ao assumir a forma, pode trocar de constelação no início de cada turno.']],
 14:[['Cheio de Estrelas','Enquanto estiver em forma estrelada, resistência a dano de concussão, cortante e perfurante.']]}],
['Druida','Mar','Maré e tempestade: aura oceânica que fere e empurra, resistência a frio e voo sobre as ondas.','',{
 3:[['Ira do Mar','Ao usar Forma Selvagem, em vez de virar fera, envolve-se numa aura oceânica de 3 m por 10 minutos: como ação bônus, uma criatura na aura faz resistência de Constituição ou sofre dano de frio igual a um número de d6 igual ao modificador de Sabedoria e é empurrada 4,5 m.']],
 6:[['Afinidade Aquática','Deslocamento de natação igual ao seu deslocamento e resistência a dano de frio. A aura da Ira do Mar aumenta para 4,5 m.']],
 10:[['Tempestade Nascida','Enquanto a Ira do Mar estiver ativa, deslocamento de voo igual ao seu deslocamento. A aura causa dano extra e pode derrubar quem falhar na resistência.']],
 14:[['Maré Oceânica','A aura da Ira do Mar alcança 9 m e aliados escolhidos dentro dela ganham resistência a dano de frio e podem respirar debaixo d’água.']]}],
['Feiticeiro','Dracônico','Sangue de dragão: escamas, afinidade elemental, presença dracônica e asas.','',{
 3:[['Resiliência Dracônica','PV máximo aumenta em uma quantidade igual ao seu nível de feiticeiro. Sem armadura, CA = 10 + Destreza + Carisma, pois escamas cobrem o corpo.'],
    ['Magias Dracônicas','Sempre tem preparadas, conforme o nível: Alterar-se, Orbe Cromático, Comando e Falar com Animais; depois Medo e Voar; depois Olho Arcano e Encantar Monstro; por fim Lendas e Histórias e Convocar Dragão. Não contam no limite de preparadas.'],
    ['Ancestral Dracônico','Escolha um tipo de dragão e o dano dele (ácido, elétrico, fogo, frio ou veneno). Fala, lê e escreve Dracônico.']],
 6:[['Afinidade Elemental','Resistência ao dano do seu ancestral. Ao conjurar uma magia que causa esse dano, soma o modificador de Carisma a uma jogada de dano dela.']],
 14:[['Asas Dracônicas','Ação bônus: brotam asas espectrais e ganha deslocamento de voo igual ao seu deslocamento, até dispensá-las como ação bônus. Não funciona com armadura que não acomode as asas.']],
 18:[['Companheiro Dracônico','Sempre tem Convocar Dragão (summon dragon) preparado e pode conjurá-lo 1×/descanso longo sem espaço nem componente material; ao conjurá-lo assim, ele não exige concentração e dura 1 minuto.']]}],
['Feiticeiro','Magia Selvagem','Magia caótica: surtos imprevisíveis, sorte que dobra o destino e magia controlada no fim.','',{
 3:[['Surto de Magia Selvagem','Uma vez por turno, ao conjurar uma magia de feiticeiro com espaço, o mestre pode mandar rolar 1d20: se sair 1, role na tabela de surto de magia selvagem e aplique o efeito caótico.'],
    ['Marés do Caos','Vantagem numa jogada de ataque, teste de atributo ou resistência. Depois de usar, o mestre pode fazer o próximo surto acontecer sem rolagem para recuperar o uso; senão, volta em descanso longo.']],
 6:[['Dobrar a Sorte','Reação, gastando 2 pontos de feitiçaria: quando uma criatura que você vê faz um teste de d20, soma ou subtrai 1d4 do resultado.']],
 14:[['Caos Controlado','Ao rolar na tabela de surto, role duas vezes e escolha um dos resultados.']],
 18:[['Surto Domado','Ao rolar na tabela de surto de magia selvagem, pode gastar 1 ponto de feitiçaria para escolher o resultado da tabela em vez de rolar.']]}],
['Feiticeiro','Aberrante','Mente alienígena: telepatia, magias psíquicas sem componentes e forma aberrante.','Sempre preparadas conforme o nível: Lascas Mentais (mind sliver), Braços de Hadar, Sussurros Dissonantes · Acalmar Emoções, Detectar Pensamentos · Fome de Hadar, Enviar Mensagem · Tentáculos Negros, Convocar Aberração · Elo Telepático de Rary, Telecinesia',{
 3:[['Magia Psíquica','As magias aberrantes ficam sempre preparadas e não contam no limite. Ao subir de nível, pode trocar uma delas por outra magia de Adivinhação ou Encantamento de bruxo, feiticeiro ou mago do mesmo nível.'],
    ['Fala Telepática','Ação bônus: abre conexão telepática com uma criatura a até 9 m por um número de minutos igual ao nível de feiticeiro; vocês conversam telepaticamente se compartilharem um idioma.']],
 6:[['Defesas Psíquicas','Resistência a dano psíquico e vantagem em resistências contra Enfeitiçado e Amedrontado.'],
    ['Conjuração Revelada','Ao conjurar uma magia aberrante, pode gastar pontos de feitiçaria iguais ao nível dela em vez de espaço; conjurando assim, ela não exige componentes verbais, somáticos ou materiais (exceto materiais consumidos com custo).']],
 14:[['Carne Aberrante','Ação bônus, gastando 1 ponto de feitiçaria: por 10 minutos, escolha um benefício — natação igual ao deslocamento e respirar debaixo d’água; voo igual ao deslocamento com pairar; deslocamento +3 m e atravessar espaços estreitos; ou ver criaturas invisíveis a até 18 m.']],
 18:[['Explosão de Distorção','Ação, gastando 5 pontos de feitiçaria: teleporta-se até 36 m e cada criatura a até 9 m do espaço que deixou faz resistência de Força ou sofre 3d10 de dano de força e é puxada para perto do ponto de saída.']]}],
['Feiticeiro','Relógio','Ordem mecânica de Mechanus: anula vantagem e desvantagem, protege aliados e restaura a ordem.','Sempre preparadas conforme o nível: Alarme, Proteção contra o Mal e o Bem · Auxílio, Restauração Menor · Dissipar Magia, Proteção contra Energia · Movimentação Livre, Convocar Construto · Restauração Maior, Muralha de Força',{
 3:[['Magia do Relógio','As magias do relógio ficam sempre preparadas e não contam no limite. Ao subir de nível, pode trocar uma por outra magia de Abjuração ou Transmutação de bruxo, feiticeiro ou mago do mesmo nível.'],
    ['Restaurar Equilíbrio','Reação, quando uma criatura a até 18 m está prestes a rolar com vantagem ou desvantagem: cancela a vantagem/desvantagem dessa rolagem. Usos = modificador de Carisma por descanso longo.']],
 6:[['Bastião da Lei','Ação, gastando de 1 a 5 pontos de feitiçaria: cria uma proteção arcana em você ou num aliado a até 9 m, com dados de proteção (d8) iguais aos pontos gastos. Quando a criatura protegida sofre dano, ela pode gastar dados para reduzir o dano pela soma rolada. Dura até descanso longo.']],
 14:[['Transe da Ordem','Ação bônus, gastando 5 pontos de feitiçaria: por 1 minuto, testes de d20 seus abaixo de 10 viram 10 e ataques contra você não podem ter vantagem.']],
 18:[['Cavalgada do Relógio','Ação, gastando 7 pontos de feitiçaria: convoca espíritos modrons numa esfera de 9 m por 1 minuto (concentração). Aliados dentro dela recuperam 100 PV divididos como você escolher ao ativar, e inimigos dentro dela têm desvantagem em ataques e resistências contra suas magias, além de magias de cura e dano dentro da esfera usarem valores máximos.']]}],
['Guerreiro','Campeão','Críticos mais frequentes, atletismo heroico e regeneração no fim da carreira.','',{
 3:[['Crítico Aprimorado','Ataques com arma e desarmados causam acerto crítico com 19 ou 20 no d20.'],
    ['Atleta Notável','Vantagem em Iniciativa e em testes de Atletismo. Ao causar crítico, move-se metade do deslocamento sem provocar ataques de oportunidade.']],
 7:[['Estilo de Luta Adicional','Escolha um segundo Estilo de Luta.']],
 10:[['Herói do Povo','Inspiração Heroica no início de cada turno em combate, se não tiver nenhuma.']],
 15:[['Crítico Superior','Críticos com 18, 19 ou 20 no d20.']],
 18:[['Sobrevivente','No início do seu turno, se tiver metade ou menos do PV máximo e pelo menos 1 PV, recupera PV iguais a 5 + modificador de Constituição. Além disso, vantagem em resistências contra morte, e 18–20 nelas conta como sucesso com dois acertos.']]}],
['Guerreiro','Mestre de Batalha','Manobras e dados de superioridade para controlar o campo de batalha.','',{
 3:[['Superioridade em Combate','Aprende três manobras e ganha quatro dados de superioridade (d8), que voltam em descanso curto ou longo. A CD das manobras é 8 + Força ou Destreza (a maior) + proficiência. O catálogo de manobras está na seção de escolhas da classe.'],
    ['Estudante da Guerra','Proficiência com um tipo de ferramentas de artesão e em uma perícia de guerreiro à escolha.']],
 7:[['Conheça seu Inimigo','Ação bônus: estuda uma criatura a até 9 m e descobre se ela é imune, resistente ou vulnerável a algum dano, ou se tem alguma condição. 1×/descanso longo, ou gastando um dado de superioridade.'],
    ['Superioridade Aprimorada','Aprende mais duas manobras e ganha um dado de superioridade extra (cinco no total).']],
 10:[['Superioridade Aprimorada (maior)','Dados de superioridade viram d10. Aprende mais duas manobras e ganha um dado extra (seis no total).']],
 15:[['Implacável','Ao rolar Iniciativa sem dados de superioridade, recupera um dado. Aprende mais duas manobras e ganha um dado extra (sete no total).']],
 18:[['Superioridade Suprema','Dados de superioridade viram d12.']]}],
['Guerreiro','Cavaleiro Místico','Magia de mago misturada a armas vinculadas: escudo arcano, teleporte e golpes que abrem caminho para magias.','Conjura magias de mago (Inteligência), principalmente de Abjuração e Evocação; truques: 2 (3 no 10º nível). Espaços de terço-conjurador: 2 de 1º nível no 3º, crescendo até espaços de 4º nível no 19º.',{
 3:[['Conjuração','Prepara magias de mago com Inteligência. Ao aprender magias, a maioria precisa ser de Abjuração ou Evocação, com exceções em certos níveis. Usa foco arcano.'],
    ['Vínculo com Arma','Ritual de 1 hora vincula até duas armas: você não pode ser desarmado delas sem ficar Incapacitado e, como ação bônus, teleporta uma arma vinculada para sua mão se estiver no mesmo plano.']],
 7:[['Magia de Guerra','Ao usar a ação Atacar, pode trocar um ataque pela conjuração de um truque de mago com tempo de conjuração de uma ação.']],
 10:[['Golpe Místico','Ao acertar uma criatura com arma, ela tem desvantagem na próxima resistência contra uma magia sua conjurada antes do fim do seu próximo turno.']],
 15:[['Investida Arcana','Ao usar Surto de Ação, pode se teleportar até 9 m antes ou depois da ação extra.']],
 18:[['Magia de Guerra Aprimorada','Ao usar a ação Atacar, pode trocar dois ataques pela conjuração de uma magia de mago de 1º ou 2º nível com tempo de conjuração de uma ação.']]}],
['Guerreiro','Guerreiro Psíquico','Poder psiônico que protege aliados, empurra inimigos e fortalece golpes.','',{
 3:[['Poder Psiônico','Dados de Energia Psiônica: o dobro do bônus de proficiência, tamanho d6 (d8 no 5º, d10 no 11º, d12 no 17º); volta 1 dado em descanso curto e todos em descanso longo. Usos: Campo Protetor (reação: reduz dano de criatura a até 9 m em dado + Inteligência), Golpe Psiônico (uma vez por turno, ao acertar com arma a até 9 m, +dado de dano de força) e Movimento Telecinético (ação: move um objeto solto Grande ou menor, ou uma criatura voluntária, até 9 m; se for criatura hostil, ela faz resistência de Força).']],
 7:[['Salto Psiônico','Ação bônus, gastando um dado de Energia Psiônica: voo igual ao dobro do deslocamento até o fim do turno.'],
    ['Telecinésia','Conjura Mãos Mágicas sem componentes e ela fica invisível; pode gastar um dado para conjurar Telecinesia sem espaço, 1×/descanso longo.']],
 10:[['Baluarte de Força','Ação bônus, gastando um dado de Energia Psiônica: você e aliados escolhidos a até 9 m (até o modificador de Inteligência) ganham meia cobertura por 1 minuto ou até ficar Incapacitado.']],
 15:[['Muralha de Força Psiônica','Conjura Muralha de Força sem espaço nem componentes, gastando um dado de Energia Psiônica; dura até 10 minutos com concentração. 1×/descanso longo.']],
 18:[['Mestre Telecinético','Conjura Telecinesia sem espaço e pode conjurá-la de novo gastando um dado de Energia Psiônica. Ao conjurar, pode fazer um ataque com arma como ação bônus.']]}],
['Ladino','Assassino','Venenos, disfarces e golpe mortal em alvos desprevenidos.','',{
 3:[['Assassinato','Vantagem em Iniciativa. No primeiro turno de combate, ataques contra criaturas que ainda não agiram têm vantagem, e acertar uma criatura Surpresa causa dano extra igual ao nível de ladino.'],
    ['Ferramentas do Assassino','Proficiência com kit de disfarce e kit de envenenador.']],
 9:[['Especialista em Infiltração','Mestre em disfarces e imitação: vantagem em Enganação para se passar por outra pessoa e pode criar identidades falsas com tempo e recursos.']],
 13:[['Armas Venenosas','Ao aplicar veneno numa arma, a CD dele aumenta em 2 e, ao causar Ataque Furtivo com arma envenenada, o alvo sofre 2d6 de dano de veneno extra se falhar na resistência contra o veneno.']],
 17:[['Golpe Mortal','Ao acertar uma criatura Surpresa no primeiro turno, ela faz resistência de Constituição (CD 8 + Destreza + proficiência) ou o dano do ataque é dobrado.']]}],
['Ladino','Ladrão','Mãos rápidas, escalada ágil e uso de itens mágicos de qualquer classe.','',{
 3:[['Mãos Rápidas','Ação Astuta também serve para: teste de Prestidigitação (furtar, desarmar armadilha, abrir fechadura), usar um objeto ou ativar um item mágico que exija ação.'],
    ['Trabalho de Segundo Andar','Deslocamento de escalada igual ao seu deslocamento e distância de salto aumenta em 1,5 m usando Destreza.']],
 9:[['Furtividade Suprema','Vantagem em Furtividade se você se mover no máximo 1,5 m no mesmo turno.']],
 13:[['Usar Dispositivo Mágico','Pode sintonizar até quatro itens mágicos, ignorar requisitos de classe, espécie e nível para usar itens mágicos e, ao usar um item com cargas, pode não gastar carga rolando 6 num d6.']],
 17:[['Reflexos de Ladrão','Dois turnos na primeira rodada de combate: um na sua Iniciativa normal e outro na Iniciativa −10.']]}],
['Ladino','Trapaceiro Arcano','Magia de ilusão e encantamento com mão mágica furtiva que rouba e desarma à distância.','Conjura magias de mago (Inteligência), principalmente de Encantamento e Ilusão; truques: 3 (incluindo Mãos Mágicas). Espaços de terço-conjurador: 2 de 1º nível no 3º, crescendo até espaços de 4º nível no 19º.',{
 3:[['Conjuração','Prepara magias de mago com Inteligência. Ao aprender magias, a maioria precisa ser de Encantamento ou Ilusão, com exceções em certos níveis. Usa foco arcano.'],
    ['Mão Mágica Trapaceira','Mãos Mágicas fica invisível e pode, com sua ação bônus de Ação Astuta, guardar/recuperar objetos, furtar bolsos e usar ferramentas de ladrão para abrir fechaduras e desarmar armadilhas à distância.']],
 9:[['Emboscada Mágica','Se estiver Escondido ao conjurar uma magia numa criatura, ela tem desvantagem na resistência contra essa magia neste turno.']],
 13:[['Trapaceiro Versátil','Ação bônus: designa uma criatura a até 1,5 m da sua mão mágica; até o fim do turno, você tem vantagem em ataques contra ela.']],
 17:[['Ladrão de Magias','Reação, quando uma criatura conjura uma magia que afeta você ou inclui você na área: resistência de Inteligência contra a CD dela; se passar, nega o efeito em você e aprende a magia por 8 horas (se for de nível que possa conjurar), podendo conjurá-la uma vez com seus espaços.']]}],
['Ladino','Faca da Alma','Lâminas psíquicas e dados de energia mental que salvam testes e viram teleporte.','',{
 3:[['Lâminas Psíquicas','Ao atacar, pode manifestar uma lâmina psíquica (arma simples corpo a corpo ou à distância 18/36 m, 1d6 + Destreza psíquico, acuidade e arremesso). Como ação bônus, faz um segundo ataque com outra lâmina causando 1d4 + Destreza. As lâminas somem depois do ataque e não deixam marcas.'],
    ['Dados de Energia Psíquica','Dados de energia: o dobro do bônus de proficiência, tamanho d6 (d8 no 5º, d10 no 11º, d12 no 17º); volta 1 em descanso curto e todos em descanso longo. Usos: Energia Psiônica (some o dado a um teste de perícia ou ferramenta que falharia; só gasta se virar sucesso) e Sussurros Psíquicos (telepatia com criaturas escolhidas a até 1,5 km por um número de horas igual ao dado rolado; 1×/descanso longo grátis).']],
 9:[['Lâminas da Alma','Ao atacar com lâmina psíquica, pode gastar um dado de energia e somá-lo à jogada de ataque se errar. Além disso, ação bônus gastando um dado: teleporta-se um número de metros igual a 3 × dado rolado para espaço visível desocupado.']],
 13:[['Véu Psíquico','Ação, gastando um dado de energia: fica Invisível por 1 hora ou até causar dano ou forçar resistência. 1×/descanso longo grátis.']],
 17:[['Dilacerar a Mente','Ao causar Ataque Furtivo com lâmina psíquica, o alvo faz resistência de Sabedoria (CD 8 + Destreza + proficiência) ou fica Atordoado por 1 minuto, repetindo no fim de cada turno. 1×/descanso longo, ou gastando três dados de energia.']]}],
['Mago','Abjuração','Escudo arcano que absorve dano, contramágica superior e resistência a magia.','',{
 3:[['Erudito da Abjuração','Adiciona ao grimório duas magias de Abjuração de nível que possa conjurar; sempre que ganhar acesso a um novo nível de espaços de magia, adiciona outra magia de Abjuração desse nível ao grimório.'],
    ['Proteção Arcana','Ao conjurar uma magia de Abjuração com espaço, cria uma proteção mágica com PV iguais a 2 × nível de mago + Inteligência. Ela absorve dano antes de você; ao conjurar outra abjuração, ela recupera PV iguais a 2 × nível do espaço. Se cair a 0, some até você conjurar outra abjuração. 1×/descanso longo para criar; nos outros usos, gaste um espaço de magia.']],
 6:[['Proteção Projetada','Reação, quando uma criatura a até 9 m sofre dano: sua Proteção Arcana absorve esse dano no lugar dela.']],
 10:[['Contramágica Aprimorada','Ao conjurar Contramágica, soma o bônus de proficiência ao teste de atributo para interromper a magia, e se interromper, o espaço de Contramágica não é gasto.']],
 14:[['Resistência a Magia','Vantagem em resistências contra magias e resistência ao dano de magias.']]}],
['Mago','Adivinhação','Presságios que substituem resultados de dados e sentidos que enxergam além.','',{
 3:[['Erudito da Adivinhação','Adiciona ao grimório duas magias de Adivinhação de nível que possa conjurar; sempre que ganhar acesso a um novo nível de espaços de magia, adiciona outra magia de Adivinhação desse nível ao grimório.'],
    ['Presságio','Ao fim de um descanso longo, role dois d20 e guarde os resultados. Antes de você ou uma criatura que vê fazer um teste de d20, pode substituir a rolagem por um presságio guardado. Cada presságio só pode ser usado uma vez.']],
 6:[['Adivinhação Especializada','Ao conjurar uma magia de Adivinhação com espaço de 2º nível ou maior, recupera um espaço gasto de nível menor (máximo 5º).']],
 10:[['Terceiro Olho','Ação bônus: ganha um benefício por 1 minuto — visão no escuro de 36 m, ver criaturas e objetos invisíveis a até 9 m, ler qualquer idioma, ou ver no Plano Etéreo a até 9 m. 1×/descanso curto ou longo.']],
 14:[['Presságio Maior','Role três d20 para o Presságio em vez de dois.']]}],
['Mago','Evocação','Explosões moldadas para poupar aliados e dano maximizado.','',{
 3:[['Erudito da Evocação','Adiciona ao grimório duas magias de Evocação de nível que possa conjurar; sempre que ganhar acesso a um novo nível de espaços de magia, adiciona outra magia de Evocação desse nível ao grimório.'],
    ['Truque Potente','Truques seus que causam dano ainda causam metade do dano se o alvo passar na resistência ou você errar o ataque.']],
 6:[['Moldar Magia','Ao conjurar uma magia de Evocação que afeta outras criaturas, escolha um número delas igual a 1 + nível do espaço: elas passam automaticamente na resistência e não sofrem dano se normalmente sofreriam metade.']],
 10:[['Evocação Potencializada','Soma o modificador de Inteligência a uma jogada de dano de uma magia de mago de Evocação.']],
 14:[['Sobrecarga','Ao conjurar uma magia de mago de 1º a 5º nível que causa dano, causa o dano máximo em vez de rolar. A primeira vez por descanso longo é segura; usos seguintes causam dano necrótico em você (2d12 por nível da magia, +1d12 a cada uso extra) que não pode ser reduzido.']]}],
['Mago','Ilusão','Ilusões que enganam sentidos, mudam de forma e viram reais.','',{
 3:[['Erudito da Ilusão','Adiciona ao grimório duas magias de Ilusão de nível que possa conjurar; sempre que ganhar acesso a um novo nível de espaços de magia, adiciona outra magia de Ilusão desse nível ao grimório.'],
    ['Ilusão Aprimorada','Conjura Ilusão Menor sem espaço, com som e imagem ao mesmo tempo, alcance de 18 m e pode conjurá-la como ação bônus.']],
 6:[['Ilusões Maleáveis','Ação: muda a natureza de uma ilusão sua com duração de 1 minuto ou mais (dentro dos limites da magia), se estiver a até 9 m dela.']],
 10:[['Autoimagem Ilusória','Reação, quando uma criatura acerta você: cria uma duplicata ilusória que faz o ataque errar. 1×/descanso curto ou longo, ou gastando um espaço de magia de 2º nível ou maior.']],
 14:[['Realidade Ilusória','Ação bônus: torna real, por 1 minuto, um objeto inanimado não mágico que faça parte de uma ilusão sua de 1º nível ou maior. O objeto não pode causar dano direto nem ser usado como arma.']]}],
['Monge','Mão Aberta','Técnicas de empurrar, derrubar e negar reações, cura interna e o toque da morte.','',{
 3:[['Técnica da Mão Aberta','Ao acertar um ataque da Rajada de Golpes, escolha um efeito: o alvo faz resistência de Destreza ou fica Caído; resistência de Força ou é empurrado 4,5 m; ou não pode fazer reações até o início do próximo turno dele.']],
 6:[['Integridade Corporal','Ação bônus: recupera PV iguais a 3 × nível de monge. 1×/descanso longo.']],
 11:[['Tranquilidade','Ao fim de um descanso longo, ganha o efeito de Santuário até o próximo descanso longo (CD 8 + Sabedoria + proficiência); termina se você atacar ou conjurar magia que afete um inimigo.']],
 17:[['Palma Vibrante','Ao acertar um ataque desarmado, gasta 4 Pontos de Foco e planta vibrações no alvo por um número de dias igual ao nível de monge. Como ação, pode encerrá-las: o alvo faz resistência de Constituição ou cai a 0 PV; se passar, sofre 10d12 de dano necrótico. Só uma criatura marcada por vez.']]}],
['Monge','Sombras','Trevas, teleporte entre sombras e furtividade sobrenatural.','',{
 3:[['Artes das Sombras','Gasta 1 Ponto de Foco para conjurar Escuridão, Visão no Escuro, Passar sem Rastro ou Silêncio sem componentes. Aprende o truque Ilusão Menor. Pode ver através da Escuridão que você mesmo criou.']],
 6:[['Passo das Sombras','Ação bônus: teleporta-se até 18 m de uma área de penumbra ou escuridão para outra e ganha vantagem no próximo ataque corpo a corpo neste turno.']],
 11:[['Manto das Sombras','Ação, gastando 3 Pontos de Foco: fica Invisível por 1 minuto ou até atacar, conjurar magia ou entrar em luz plena.']],
 17:[['Oportunista','Reação, quando uma criatura a até 1,5 m é atingida por um ataque de outra pessoa: faz um ataque corpo a corpo contra ela.']]}],
['Monge','Elementos','Golpes elementais à distância e controle do campo com os quatro elementos.','',{
 3:[['Sintonia Elemental','Ao entrar no estado elemental (ação bônus, 1 Ponto de Foco, 10 minutos): ataques desarmados ganham alcance de +3 m e podem causar dano ácido, frio, fogo, elétrico ou trovejante; ao acertar, pode forçar resistência de Força ou empurrar 3 m ou derrubar. Aprende o truque Arte Druídica (Sabedoria conjura).']],
 6:[['Explosão Elemental','Gasta 2 Pontos de Foco: esfera elemental de 6 m de raio a até 36 m; criaturas fazem resistência de Destreza ou sofrem 3d8 de dano do tipo escolhido (metade se passarem).']],
 11:[['Passo dos Elementos','Enquanto a Sintonia Elemental durar: deslocamento de voo e de natação iguais ao seu deslocamento.']],
 17:[['Encarnar Elementos','Enquanto a Sintonia Elemental durar: resistência a um tipo de dano elemental escolhido ao ativá-la, e uma vez por turno seus ataques desarmados causam 1d10 de dano extra desse tipo.']]}],
['Monge','Misericórdia','Toque que cura aliados ou envenena inimigos, com máscara de médico de batalha.','',{
 3:[['Mão da Cura','Gasta 1 Ponto de Foco: toca uma criatura e restaura PV iguais a um dado de Artes Marciais + Sabedoria. Ao usar Rajada de Golpes, pode trocar um ataque desarmado por esse toque sem gastar Foco extra.'],
    ['Mão do Dano','Uma vez por turno, ao acertar um ataque desarmado, gasta 1 Ponto de Foco para causar dano necrótico extra igual a um dado de Artes Marciais + Sabedoria.'],
    ['Implementos da Misericórdia','Proficiência em Intuição e Medicina e com kit de herbalismo; ganha uma máscara especial.']],
 6:[['Toque do Médico','Mão da Cura também encerra uma condição: Cego, Surdo, Paralisado, Envenenado ou Atordoado. Mão do Dano também deixa o alvo Envenenado até o fim do próximo turno dele.']],
 11:[['Rajada de Cura e Dano','Ao usar Rajada de Golpes, pode trocar cada ataque desarmado por Mão da Cura sem gastar Foco, e pode usar Mão do Dano sem gastar Foco uma vez por turno.']],
 17:[['Mão da Misericórdia Final','Ação, gastando 5 Pontos de Foco: toca uma criatura morta há no máximo 24 horas e a traz de volta com PV iguais a 4d10 + Sabedoria, removendo condições como Cego, Surdo, Paralisado, Envenenado e Atordoado. 1×/descanso longo.']]}],
['Paladino','Devoção','Juramento clássico de honra: arma sagrada, aura de devoção e luz que repele o mal.','Sempre preparadas: 3º Proteção contra o Mal e o Bem, Escudo da Fé · 5º Auxílio, Zona da Verdade · 9º Farol de Esperança, Dissipar Magia · 13º Movimentação Livre, Guardião da Fé · 17º Comunhão, Coluna de Chamas',{
 3:[['Arma Sagrada','Canalizar Divindade: ação, por 10 minutos ou até soltar a arma, uma arma corpo a corpo sua soma o modificador de Carisma às jogadas de ataque, causa dano radiante ou do tipo normal (escolha ao acertar) e emite luz plena em 6 m e penumbra por mais 6 m.']],
 7:[['Aura de Devoção','Você e aliados na sua Aura de Proteção são imunes à condição Enfeitiçado.']],
 15:[['Pureza de Espírito','Sempre sob o efeito de Proteção contra o Mal e o Bem.']],
 20:[['Nimbo Sagrado','Ação bônus: por 1 minuto, luz plena em 9 m e penumbra por mais 9 m; inimigos que começam o turno na luz sofrem 10 de dano radiante, e você tem vantagem em resistências contra magias de ínferos e mortos-vivos. 1×/descanso longo, ou gastando um espaço de magia de 5º nível.']]}],
['Paladino','Glória','Herói lendário de feitos atléticos e presença inspiradora.','Sempre preparadas: 3º Disparo Guia, Heroísmo · 5º Aprimorar Atributo, Arma Mágica · 9º Aceleração, Proteção contra Energia · 13º Compulsão, Movimentação Livre · 17º Lenda (legend lore), Presença Régia de Yolande',{
 3:[['Atleta Inigualável','Canalizar Divindade: ação bônus, por 10 minutos tem vantagem em Atletismo e Acrobacia, pode carregar/empurrar/arrastar/levantar o dobro e a distância de salto aumenta em 3 m.'],
    ['Golpe Inspirador','Canalizar Divindade: ao usar Destruição Divina, distribui PV temporários iguais a 2d8 + nível de paladino entre criaturas a até 9 m.']],
 7:[['Aura de Alacridade','Seu deslocamento aumenta em 3 m. Aliados que começam o turno na sua Aura de Proteção ganham +3 m de deslocamento até o fim do turno deles.']],
 15:[['Defesa Gloriosa','Reação, quando você ou um aliado a até 3 m é atingido por um ataque: soma o modificador de Carisma à CA contra esse ataque; se ele errar por isso, você pode fazer um ataque com arma contra o atacante se estiver ao alcance. Usos = modificador de Carisma por descanso longo.']],
 20:[['Lenda Viva','Ação bônus: por 1 minuto, vantagem em testes de Carisma, uma vez por turno pode transformar um ataque que errou em acerto, e pode refazer uma resistência que falhou. Cada benefício 1× durante a transformação. 1×/descanso longo, ou gastando um espaço de magia de 5º nível.']]}],
['Paladino','Vingança','Caçador implacável de um alvo marcado pelo voto de inimizade.','Sempre preparadas: 3º Perdição (bane), Marca do Caçador · 5º Segurar Pessoa, Passo Nebuloso · 9º Aceleração, Proteção contra Energia · 13º Banimento, Porta Dimensional · 17º Segurar Monstro, Vidência',{
 3:[['Voto de Inimizade','Canalizar Divindade: ação bônus, marca uma criatura a até 9 m por 1 minuto ou até ela cair a 0 PV ou você ficar Incapacitado: você tem vantagem em jogadas de ataque contra ela. Se ela cair, pode transferir o voto para outra criatura a até 9 m sem gastar outro uso.']],
 7:[['Vingador Implacável','Ao acertar um ataque de oportunidade, pode se mover até metade do deslocamento como parte da reação, sem provocar ataques de oportunidade desse alvo.']],
 15:[['Alma da Vingança','Reação, quando a criatura do seu Voto de Inimizade faz um ataque: faz um ataque corpo a corpo com arma contra ela se estiver ao alcance.']],
 20:[['Anjo Vingador','Ação bônus: por 1 hora, voo de 18 m com pairar e aura de medo de 9 m; inimigos que começam o turno nela fazem resistência de Sabedoria ou ficam Amedrontados por 1 minuto ou até sofrerem dano, e seus ataques contra criaturas Amedrontadas assim têm vantagem. 1×/descanso longo, ou gastando um espaço de magia de 5º nível.']]}],
['Paladino','Anciões','Guardião da luz e da natureza contra as trevas: fúria da natureza, aura contra magia e forma ancestral.','Sempre preparadas: 3º Golpe Enredante, Falar com Animais · 5º Passo Nebuloso, Raio Lunar · 9º Crescer Plantas, Proteção contra Energia · 13º Tempestade de Gelo, Pele de Pedra · 17º Comunhão com a Natureza, Passo Arbóreo',{
 3:[['Fúria da Natureza','Canalizar Divindade: ação, vinhas espectrais prendem cada criatura escolhida a até 4,5 m que falhar numa resistência de Força ou Destreza: fica Contida por 1 minuto, repetindo a resistência no fim de cada turno.']],
 7:[['Aura de Proteção contra Magia','Você e aliados na sua Aura de Proteção têm resistência ao dano de magias.']],
 15:[['Sentinela Imortal','Ao cair a 0 PV sem morrer, volta a 1 PV; além disso, não sofre os efeitos da velhice e não pode ser envelhecido magicamente. 1×/descanso longo.']],
 20:[['Campeão Ancestral','Ação bônus: por 1 minuto, recupera 10 PV no início de cada turno, conjura magias de paladino com tempo de uma ação como ação bônus e inimigos a até 9 m têm desvantagem em resistências contra suas magias e Canalizar Divindade. 1×/descanso longo, ou gastando um espaço de magia de 5º nível.']]}],
['Paladino','Juramento do Alvorecer','Juramento da mesa do Aurelian: farol de esperança que garante que o amanhã exista.','Sempre preparadas: 3º Luz (truque), Fogo das Fadas, Mãos Flamejantes, Escudo da Fé',{
 3:[['Luz do Amanhã','Aprende o truque Luz e pode conjurá-lo sem componentes materiais, com aparência dos primeiros raios do amanhecer; enquanto consciente, sua luz não se apaga por efeitos não mágicos. Visão no Escuro de 18 m (ou +18 m se já tiver).'],
    ['Clarão da Aurora','Canalizar Divindade: ação bônus, apresenta o símbolo sagrado e ganha PV temporários iguais ao Carisma + nível de paladino. Por 1 minuto emite luz brilhante de 6 m e fraca por mais 6 m; você e aliados na luz brilhante têm vantagem contra Amedrontado. Quando você ou um aliado na luz brilhante sofre dano, pode usar a reação para reduzir esse dano em 1d10 + Carisma; se cair a 0, o alvo pode se levantar se estiver Caído, sem gastar movimento. A luz some se ficar Incapacitado.'],
    ['Julgamento do Sol Nascente','Canalizar Divindade: ação, cada criatura escolhida num cone de 4,5 m faz resistência de Constituição. Falha: 2d8 + Carisma de dano radiante e Cego até o início do seu próximo turno. Sucesso: metade do dano, sem Cego. Mortos-vivos e corruptores têm desvantagem. Dano sobe para 3d8 no 7º, 4d8 no 13º e 5d8 no 18º nível.']],
 7:[['Presença do Amanhecer','Você e aliados a até 3 m têm resistência a dano radiante, não podem ser Amedrontados enquanto você estiver consciente e recuperam PV adicionais iguais ao seu Carisma ao recuperar PV por magia ou habilidade. Raio sobe para 9 m no 18º nível.'],
    ['Expansão da Luz','Quando você ou um aliado na Presença do Amanhecer começa o turno com 0 PV fazendo testes contra a morte, tem vantagem no próximo teste; uma vez por descanso longo por criatura.']],
 15:[['Corpo da Aurora','Imunidade a Amedrontado e resistência a dano necrótico.'],
    ['Luz Inextinguível','Com metade ou menos dos PV máximos: luz brilhante de 9 m, ataques com armas e desarmados causam +1d8 radiante, vantagem em resistências de Constituição e, uma vez por turno ao causar dano radiante, pode impedir a criatura de recuperar PV até o início do seu próximo turno. Não funciona Incapacitado.']],
 20:[['Avatar do Alvorecer','Ação bônus: por 1 minuto, luz brilhante de 18 m (luz solar) e fraca por mais 18 m; hostis que entram ou começam o turno na luz brilhante sofrem 2d8 radiante (4d8 se mortos-vivos ou corruptores). Ao acertar, o alvo faz resistência de Constituição ou fica Cego até o início do seu próximo turno. Reação, até 3 vezes na transformação, para deixar você ou um aliado na luz com 1 PV em vez de cair a 0. Uma vez, ao acertar corpo a corpo, A Última Luz causa +10d8 radiante (+15d8 contra morto-vivo ou corruptor) e encerra a transformação.']]}],
['Patrulheiro','Caçador','Presas e táticas contra hordas ou monstros enormes, com defesa contra multiataques.','',{
 3:[['Lore do Caçador','Ao acertar a criatura marcada pela sua Marca do Caçador, pode saber se ela tem imunidade, resistência ou vulnerabilidade a algum dano.'],
    ['Presa do Caçador','Escolha um benefício (pode trocar ao terminar um descanso curto ou longo). Matador de Colossos: uma vez por turno, +1d8 de dano contra criatura abaixo do PV máximo. Rompedor de Hordas: uma vez por turno, ao acertar com arma, faz outro ataque contra criatura diferente a até 1,5 m do alvo original e dentro do alcance.']],
 7:[['Táticas Defensivas','Escolha um benefício (pode trocar em descanso curto ou longo). Escapar da Horda: ataques de oportunidade contra você têm desvantagem. Defesa contra Multiataque: quando uma criatura acerta você, você ganha +4 na CA contra os outros ataques dela neste turno.']],
 11:[['Presa Superior','Uma vez por turno, ao causar dano à criatura marcada pela Marca do Caçador, causa o dano extra da marca também a outra criatura a até 9 m dela que você veja.']],
 15:[['Defesa Superior do Caçador','Reação, ao sofrer dano: ganha resistência a esse dano e a todos os outros danos do mesmo tipo até o fim do turno.']]}],
['Patrulheiro','Mestre das Feras','Companheiro primal que luta, voa ou nada ao seu lado e canaliza suas magias.','',{
 3:[['Companheiro Primal','Ação: convoca uma fera primal (da terra, do mar ou do céu) em espaço desocupado a até 1,5 m. Ela age no seu turno, move-se sozinha e, com sua ação bônus, ataca ou faz outra ação; sem comando, só se esquiva. CA = 13 + proficiência, PV = 5 + 5 × nível de patrulheiro, ataque usa seu bônus de ataque de magia e causa dano igual a 1d8 + Sabedoria. Se cair, pode revivê-la gastando um espaço de magia ao conjurá-la de novo.']],
 7:[['Treinamento Excepcional','Com sua ação bônus, o companheiro pode Disparar, Desengajar, Ajudar ou Esconder. Os ataques dele contam como mágicos.']],
 11:[['Fúria Bestial','O companheiro faz dois ataques quando você comanda o ataque dele; ao usar Marca do Caçador, ele também causa o dano extra da marca ao acertar a criatura marcada.']],
 15:[['Compartilhar Magias','Ao conjurar uma magia em si mesmo, se o companheiro estiver a até 9 m, ele também ganha o efeito.']]}],
['Patrulheiro','Andarilho Feérico','Encanto feérico, dano psíquico e passo entre mundos.','Sempre preparadas: 3º Enfeitiçar Pessoa · 5º Passo Nebuloso · 9º Convocar Feérico (summon fey) · 13º Porta Dimensional · 17º Enganar (mislead)',{
 3:[['Golpes Terríveis','Uma vez por turno, ao acertar com arma, causa 1d4 de dano psíquico extra (2d4 a partir do 11º nível).'],
    ['Glamour Sobrenatural','Vantagem em testes de Carisma e proficiência em uma perícia entre Enganação, Atuação ou Persuasão.']],
 7:[['Mente Feérica','Vantagem em resistências contra Enfeitiçado e Amedrontado. Reação, quando você ou um aliado a até 36 m é Enfeitiçado ou Amedrontado: a criatura que causou faz resistência de Sabedoria ou sofre 3d10 de dano psíquico e o efeito termina. 1×/descanso longo, ou gastando um espaço de magia.']],
 11:[['Passos Feéricos','Conjura Passo Nebuloso sem espaço um número de vezes igual ao modificador de Sabedoria por descanso longo. Ao conjurá-lo, pode levar um aliado voluntário a até 1,5 m junto.']],
 15:[['Andarilho Nebuloso','Ao conjurar Passo Nebuloso, pode também conjurar Invisibilidade sem espaço, que dura até o início do seu próximo turno.']]}],
['Patrulheiro','Perseguidor Sombrio','Caçador das trevas invisível no escuro, que embosca e some.','Sempre preparadas: 3º Disfarçar-se · 5º Truque de Corda · 9º Medo · 13º Invisibilidade Maior · 17º Semelhança (seeming)',{
 3:[['Emboscador Terrível','Bônus na Iniciativa igual ao modificador de Sabedoria. No primeiro turno de combate, seu deslocamento aumenta em 3 m e, se acertar um ataque com arma, causa 2d6 de dano extra do tipo da arma. Usos do dano extra = modificador de Sabedoria por descanso longo.'],
    ['Visão Umbral','Visão no escuro de 18 m (ou +18 m se já tiver). Enquanto estiver na escuridão, você fica invisível para criaturas que dependem de visão no escuro para vê-lo.']],
 7:[['Mente de Ferro','Proficiência em resistências de Sabedoria; se já tiver, proficiência em Inteligência ou Carisma.']],
 11:[['Fúria do Perseguidor','Uma vez por turno, ao errar um ataque com arma, pode fazer outro ataque com arma contra o mesmo alvo.']],
 15:[['Esquiva Sombria','Reação, quando uma criatura acerta você e não tem vantagem no ataque: impõe desvantagem na jogada, podendo transformar em erro.']]}],
];
const SUBCLASS_DETAILS = {};
SUBCLASS_ROWS.forEach(([cls, sub, overview, spells, features]) => {
  SUBCLASS_DETAILS[cls + '|' + sub] = { overview, spells, features };
});
