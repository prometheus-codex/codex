// Biblioteca CODEX: nomes PT/EN, resumo curto próprio e link ao 5etools.
// Sem texto protegido copiado. Categorias principais do D&D 2024.
const LIB = [];
function add(cat, pt, en, page, summary) {
  LIB.push({ cat, pt, en, summary: summary || '', url: 'https://5e.tools/' + page + '.html#' + encodeURIComponent(en.toLowerCase()) + '_xphb' });
}
[['Artífice','Artificer','dado de vida d8, infusões e itens mágicos'],['Bárbaro','Barbarian','fúria e dano corpo a corpo'],['Bardo','Bard','magia e inspiração'],['Bruxo','Warlock','pacto e espaços de pacto'],['Clérigo','Cleric','magia divina e canalizar divindade'],['Druida','Druid','forma selvagem e magia da natureza'],['Feiticeiro','Sorcerer','metamagia'],['Guerreiro','Fighter','ataques extras e manobras'],['Ladino','Rogue','ataque furtivo'],['Mago','Wizard','grimório e maior lista de magias'],['Monge','Monk','artes marciais e foco'],['Paladino','Paladin','destruição divina e auras'],['Patrulheiro','Ranger','caçador e magia primal']]
 .forEach(([pt,en,s])=>add('Classe',pt,en,'classes',s));
[['Humano','Human'],['Elfo','Elf'],['Anão','Dwarf'],['Halfling','Halfling'],['Gnomo','Gnome'],['Meio-Orc','Orc'],['Tiefling','Tiefling'],['Draconato','Dragonborn'],['Aasimar','Aasimar'],['Golias','Goliath']]
 .forEach(([pt,en])=>add('Espécie',pt,en,'races','Espécie jogável do Livro do Jogador 2024.'));
[['Acólito','Acolyte'],['Artesão','Artisan'],['Artista','Entertainer'],['Camponês','Farmer'],['Charlatão','Charlatan'],['Criminoso','Criminal'],['Eremita','Hermit'],['Escriba','Scribe'],['Guarda','Guard'],['Guia','Guide'],['Marinheiro','Sailor'],['Mercador','Merchant'],['Nobre','Noble'],['Sábio','Sage'],['Soldado','Soldier'],['Viajante','Wayfarer']]
 .forEach(([pt,en])=>add('Antecedente',pt,en,'backgrounds','Antecedente com talento de origem e bônus de atributo.'));
// Talentos D&D 2024: [nome PT, nome EN, categoria, descrição própria resumida]
// Texto resumido em português; fora do SRD, resumo curto + link 5etools.
const FEATS = [
 // --- Origem ---
 ['Alerta','Alert','Origem','Talento de origem. Soma o bônus de proficiência à Iniciativa e permite trocar sua posição na ordem de iniciativa com a de um aliado voluntário logo após rolar.'],
 ['Artesão','Crafter','Origem','Talento de origem. Proficiência com três ferramentas de artesão, desconto de 20% em itens não mágicos e fabricação rápida de um item simples por descanso longo.'],
 ['Curandeiro','Healer','Origem','Talento de origem. Com um kit de curandeiro, usa uma ação para restaurar PV de uma criatura (dado de vida dela + bônus de proficiência) e pode rerrolar 1s em dados de cura.'],
 ['Sortudo','Lucky','Origem','Talento de origem. Pontos de sorte iguais ao bônus de proficiência por descanso longo: gaste um para ter vantagem num teste de d20 seu ou impor desvantagem no ataque de um inimigo contra você.'],
 ['Iniciado em Magia','Magic Initiate','Origem','Talento de origem. Aprende dois truques e uma magia de 1º nível de uma lista escolhida (Clérigo, Druida ou Mago); conjura a magia de 1º nível uma vez por descanso longo sem espaço, ou usando espaços que tiver. Pode ser pego de novo para outra lista.'],
 ['Músico','Musician','Origem','Talento de origem. Proficiência com três instrumentos; ao fim de um descanso curto ou longo, toca para aliados próximos ganharem Inspiração Heroica.'],
 ['Atacante Selvagem','Savage Attacker','Origem','Talento de origem. Uma vez por turno, ao acertar com uma arma, pode rerrolar os dados de dano da arma e ficar com o resultado maior.'],
 ['Habilidoso','Skilled','Origem','Talento de origem. Proficiência em três perícias ou ferramentas à escolha.'],
 ['Brigão de Taverna','Tavern Brawler','Origem','Talento de origem. Ataques desarmados causam 1d4 + Força, pode empurrar ao acertar desarmado, proficiência com armas improvisadas e vantagem para escapar de agarrões.'],
 ['Duro na Queda','Tough','Origem','Talento de origem. PV máximo aumenta em 2 por nível (inclusive nos níveis futuros).'],
 // --- Gerais (4º nível+) ---
 ['Aumento de Atributo','Ability Score Improvement','Geral','Talento geral (4º nível+). +2 em um atributo ou +1 em dois, até o máximo de 20. Pode ser pego várias vezes.'],
 ['Ator','Actor','Geral','Talento geral (4º nível+). +1 Carisma, vantagem para se passar por outra pessoa e imitar vozes e sons que já ouviu.'],
 ['Atleta','Athlete','Geral','Talento geral (4º nível+). +1 Força ou Destreza, levanta-se gastando só 1,5 m, escala sem custo extra e salta após 1,5 m de corrida.'],
 ['Investida','Charger','Geral','Talento geral (4º nível+). +1 Força ou Destreza; ao usar Disparada e atacar corpo a corpo no mesmo turno, causa +1d8 de dano ou empurra o alvo 3 m.'],
 ['Chef','Chef','Geral','Talento geral (4º nível+). +1 Constituição ou Sabedoria, proficiência com utensílios de cozinheiro, refeições que rendem PV temporários e petiscos de cura.'],
 ['Especialista em Besta','Crossbow Expert','Geral','Talento geral (4º nível+). +1 Destreza, ignora a propriedade de recarga das bestas, sem desvantagem por atirar colado no inimigo e ataque extra com besta de mão na ação bônus.'],
 ['Esmagador','Crusher','Geral','Talento geral (4º nível+). +1 Força ou Constituição; dano de concussão empurra o alvo 1,5 m uma vez por turno e crítico deixa ataques contra o alvo com vantagem até seu próximo turno.'],
 ['Duelista Defensivo','Defensive Duelist','Geral','Talento geral (4º nível+). +1 Destreza; com arma de acuidade, usa a reação para somar a proficiência à CA contra um ataque corpo a corpo.'],
 ['Empunhadura Dupla','Dual Wielder','Geral','Talento geral (4º nível+). +1 Força ou Destreza, saque rápido de duas armas e ataque extra com arma leve na ação bônus mesmo sem a propriedade leve na outra.'],
 ['Durável','Durable','Geral','Talento geral (4º nível+). +1 Constituição; ação bônus para gastar um Dado de Vida e recuperar PV, e vantagem em testes de resistência contra morte.'],
 ['Adepto Elemental','Elemental Adept','Geral','Talento geral (4º nível+). Escolha um tipo de dano elemental: suas magias ignoram resistência a ele e 1s nos dados de dano viram 2.'],
 ['Toque Feérico','Fey Touched','Geral','Talento geral (4º nível+). +1 em atributo mental, aprende Passo Nebuloso e uma magia de 1º nível de Adivinhação ou Encantamento, cada uma grátis 1×/descanso longo.'],
 ['Agarrador','Grappler','Geral','Talento geral (4º nível+). +1 Força ou Destreza, vantagem para atacar quem você agarrou, arrasta sem custo extra e pode agarrar e causar dano no mesmo golpe desarmado.'],
 ['Mestre em Armas Pesadas','Great Weapon Master','Geral','Talento geral (4º nível+). +1 Força; com arma pesada, soma a proficiência ao dano uma vez por turno e ganha um ataque extra na ação bônus ao causar crítico ou derrubar um inimigo.'],
 ['Armadura Pesada','Heavily Armored','Geral','Talento geral (4º nível+). +1 Força ou Constituição e proficiência com armaduras pesadas.'],
 ['Mestre em Armadura Pesada','Heavy Armor Master','Geral','Talento geral (4º nível+). +1 Força; usando armadura pesada, reduz dano de concussão, cortante e perfurante não mágico pelo bônus de proficiência.'],
 ['Líder Inspirador','Inspiring Leader','Geral','Talento geral (4º nível+). +1 Sabedoria ou Carisma; discurso de 10 minutos dá PV temporários a até seis aliados.'],
 ['Mente Aguçada','Keen Mind','Geral','Talento geral (4º nível+). +1 Inteligência, ação bônus para estudar, sempre sabe o norte, as horas até o amanhecer/anoitecer e lembra de tudo das últimas 30 dias.'],
 ['Armadura Leve','Lightly Armored','Geral','Talento geral (4º nível+). +1 Força ou Destreza e proficiência com armaduras leves e escudos.'],
 ['Matador de Magos','Mage Slayer','Geral','Talento geral (4º nível+). +1 Força ou Destreza; 1×/descanso curto, transforma uma resistência de Inteligência, Sabedoria ou Carisma que falhou em sucesso, e acertos seus atrapalham a concentração do alvo.'],
 ['Mestre em Armadura Média','Medium Armor Master','Geral','Talento geral (4º nível+). +1 Força ou Destreza; com armadura média, soma até +3 de Destreza à CA e sem desvantagem em Furtividade.'],
 ['Armadura Média','Moderately Armored','Geral','Talento geral (4º nível+). +1 Força ou Destreza e proficiência com armaduras médias.'],
 ['Combatente Montado','Mounted Combatant','Geral','Talento geral (4º nível+). +1 Força, Destreza ou Sabedoria; vantagem contra criaturas menores que a montaria, protege a montaria de dano e redireciona ataques contra ela para você.'],
 ['Observador','Observant','Geral','Talento geral (4º nível+). +1 Inteligência ou Sabedoria, ação bônus para procurar, lê lábios e soma a proficiência à Percepção passiva e Investigação passiva.'],
 ['Perfurador','Piercer','Geral','Talento geral (4º nível+). +1 Força ou Destreza; rerrola um dado de dano perfurante por turno e crítico causa um dado extra desse dano.'],
 ['Envenenador','Poisoner','Geral','Talento geral (4º nível+). +1 Destreza ou Inteligência, proficiência com kit de envenenador, fabrica veneno que ignora resistência e aplica veneno na ação bônus.'],
 ['Mestre em Armas de Haste','Polearm Master','Geral','Talento geral (4º nível+). +1 Força ou Destreza; ataque extra com a haste na ação bônus e ataque de oportunidade quando um inimigo entra no seu alcance.'],
 ['Resiliente','Resilient','Geral','Talento geral (4º nível+). +1 em um atributo à escolha e proficiência nas resistências desse atributo.'],
 ['Conjurador Ritual','Ritual Caster','Geral','Talento geral (4º nível+). +1 em atributo mental e um livro de rituais com magias de ritual de 1º nível, que pode ampliar copiando magias encontradas.'],
 ['Sentinela','Sentinel','Geral','Talento geral (4º nível+). +1 Força ou Destreza; ataque de oportunidade reduz o deslocamento do alvo a 0, ignora Desengajar e reage a ataques contra aliados próximos.'],
 ['Toque Sombrio','Shadow Touched','Geral','Talento geral (4º nível+). +1 em atributo mental, aprende Invisibilidade e uma magia de 1º nível de Ilusão ou Necromancia, cada uma grátis 1×/descanso longo.'],
 ['Atirador de Elite','Sharpshooter','Geral','Talento geral (4º nível+). +1 Destreza; ignora cobertura parcial, sem desvantagem em alcance longo e sem desvantagem por atirar colado no inimigo.'],
 ['Mestre em Escudo','Shield Master','Geral','Talento geral (4º nível+). +1 Força; empurra com o escudo na ação bônus após atacar e usa o escudo para se proteger de efeitos de Destreza.'],
 ['Especialista em Perícia','Skill Expert','Geral','Talento geral (4º nível+). +1 em um atributo, proficiência em uma perícia e expertise em uma perícia que já domina.'],
 ['Furtivo','Skulker','Geral','Talento geral (4º nível+). +1 Destreza, visão no escuro ampliada, vantagem em Furtividade em combate e errar um tiro não revela sua posição.'],
 ['Cortador','Slasher','Geral','Talento geral (4º nível+). +1 Força ou Destreza; dano cortante reduz o deslocamento do alvo uma vez por turno e crítico impõe desvantagem nos ataques dele.'],
 ['Veloz','Speedy','Geral','Talento geral (4º nível+). +1 Destreza ou Constituição, +3 m de deslocamento, terreno difícil não atrasa ao disparar e ataques de oportunidade contra você têm desvantagem.'],
 ['Atirador de Magia','Spell Sniper','Geral','Talento geral (4º nível+). +1 em atributo mental; magias de ataque ignoram cobertura parcial, sem desvantagem por conjurar colado e alcance aumentado.'],
 ['Telecinesia','Telekinetic','Geral','Talento geral (4º nível+). +1 em atributo mental, truque Mãos Mágicas invisível e empurrão telecinético na ação bônus.'],
 ['Telepatia','Telepathic','Geral','Talento geral (4º nível+). +1 em atributo mental, fala telepática com criaturas próximas e Detectar Pensamentos grátis 1×/descanso longo.'],
 ['Conjurador de Guerra','War Caster','Geral','Talento geral (4º nível+). +1 em atributo mental, vantagem para manter concentração, conjura com as mãos ocupadas e pode conjurar uma magia como ataque de oportunidade.'],
 ['Mestre em Armas','Weapon Master','Geral','Talento geral (4º nível+). +1 Força ou Destreza e a propriedade de maestria de um tipo de arma à escolha.'],
 // --- Estilos de Luta ---
 ['Arquearia','Archery','Estilo de Luta','Estilo de Luta. +2 nas jogadas de ataque com armas à distância.'],
 ['Defesa','Defense','Estilo de Luta','Estilo de Luta. +1 na CA enquanto usa armadura.'],
 ['Duelo','Dueling','Estilo de Luta','Estilo de Luta. +2 no dano ao empunhar uma arma corpo a corpo em uma mão e nenhuma outra arma.'],
 ['Combate com Armas Grandes','Great Weapon Fighting','Estilo de Luta','Estilo de Luta. Com arma de duas mãos ou versátil, trata 1s e 2s nos dados de dano como 3.'],
 ['Protetivo','Protection','Estilo de Luta','Estilo de Luta. Com escudo, usa a reação para impor desvantagem num ataque contra um aliado a até 1,5 m de você.'],
 ['Combate com Duas Armas','Two-Weapon Fighting','Estilo de Luta','Estilo de Luta. Soma o modificador de atributo ao dano do ataque extra com a segunda arma.'],
 // --- Dádivas Épicas (19º nível+) ---
 ['Dádiva da Recuperação','Boon of Recovery','Dádiva Épica','Dádiva Épica (19º nível+). +1 em um atributo, cura a si mesmo como ação bônus e, ao cair a 0 PV, volta com metade dos PV uma vez por descanso longo.'],
 ['Dádiva da Velocidade','Boon of Speed','Dádiva Épica','Dádiva Épica (19º nível+). +1 em um atributo, +9 m de deslocamento e escapa de agarrões e contenções como ação bônus.'],
 ['Dádiva do Espírito da Noite','Boon of the Night Spirit','Dádiva Épica','Dádiva Épica (19º nível+). +1 em um atributo, fica invisível na penumbra ou escuridão e resiste a dano necrótico.'],
];
FEATS.forEach(([pt,en,cat,desc])=>add('Talento',pt,en,'feats','Talento de ' + cat + ' — ' + desc));

// ---------- Efeitos mecânicos dos talentos (extensível) ----------
// Para ativar um talento novo: declare o efeito aqui com um `kind` que a
// ficha já sabe aplicar (initiative, hp, resource, spellcasting, skills,
// saveProficiency, powerAttack, concentration) — ele ganha o selo "ativo"
// e a linha do que está aplicando. Sem entrada aqui, o talento é "descritivo".
const FEAT_EFFECTS = {
  'Alert':            { kind:'initiative',      label:'Iniciativa soma a proficiência; troca de iniciativa anotável' },
  'Magic Initiate':   { kind:'spellcasting',    label:'Magias do talento marcadas; 1 uso gratuito por descanso longo' },
  'Tough':            { kind:'hp',              label:'+2 PV por nível, aplicado no PV máximo' },
  'Lucky':            { kind:'resource',        label:'Pontos de sorte = proficiência, gastáveis e resetam no descanso longo' },
  'Skilled':          { kind:'skills',          label:'3 perícias extras marcáveis viram proficiência' },
  'Sharpshooter':     { kind:'powerAttack', mode:'ranged', label:'Tiro poderoso −5/+10 alternável nos ataques à distância' },
  'Great Weapon Master': { kind:'powerAttack', mode:'melee', label:'Golpe poderoso −5/+10 alternável nos ataques corpo a corpo' },
  'War Caster':       { kind:'concentration',   label:'Vantagem na resistência de concentração' },
  'Resilient':        { kind:'saveProficiency', label:'Proficiência na resistência do atributo escolhido' },
};
// Apelidos aceitos na ficha (nome que o jogador pode ter digitado)
const FEAT_ALIASES = { 'robustez':'Tough', 'sortudo':'Lucky', 'habilidoso':'Skilled', 'alerta':'Alert',
  'iniciado em magia':'Magic Initiate', 'atirador de elite':'Sharpshooter',
  'mestre de armas pesadas':'Great Weapon Master', 'mestre em armas pesadas':'Great Weapon Master',
  'conjurador de guerra':'War Caster', 'resiliente':'Resilient' };
const featNorm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s*\(.*\)\s*$/, '').trim();
const _mod = s => Math.floor((s - 10) / 2);
// Resolve um nome de talento (PT, EN ou apelido) para {pt,en,cat,desc,effect}
function featEffectFor(name) {
  const key = featNorm(name);
  const aliasEn = FEAT_ALIASES[key];
  const row = FEATS.find(([pt, en]) => featNorm(pt) === key || featNorm(en) === key || (aliasEn && en === aliasEn));
  if (!row) return null;
  return { pt: row[0], en: row[1], cat: row[2], desc: row[3], effect: FEAT_EFFECTS[row[1]] || null };
}
function hasFeat(c, en) {
  return (c.feats || []).some(f => { const i = featEffectFor(f); return i && i.en === en; });
}
// Iniciativa derivada: Destreza + proficiência se tiver Alerta.
function initiativeFor(c) {
  const dex = _mod((c.abilities || {}).dex || 10);
  const alert = hasFeat(c, 'Alert') ? (c.proficiencyBonus || 2) : 0;
  return { total: dex + alert, dex, alert };
}
function toughBonusFor(c) { return hasFeat(c, 'Tough') ? 2 * (c.level || 1) : 0; }
function luckyMaxFor(c) { return hasFeat(c, 'Lucky') ? (c.proficiencyBonus || 2) : 0; }
// Ataque poderoso −5/+10 (Sharpshooter/GWM): devolve números ajustados.
function powerAttackNumbers(a) {
  let damage = String(a.damage || '1d6').trim();
  const m = damage.match(/^(.+?)([+-]\d+)?$/);
  if (m && /\d+d\d+/.test(m[1])) {
    const flat = (m[2] ? parseInt(m[2], 10) : 0) + 10;
    damage = m[1] + (flat > 0 ? '+' : '') + flat;
  } else damage += '+10';
  return { bonus: (a.bonus || 0) - 5, damage };
}
// Tipo do ataque: campo kind salvo, ou inferido pelo nome.
function attackKind(a) {
  if (a.kind === 'ranged' || a.kind === 'melee') return a.kind;
  return /arco|besta|tiro|funda|zarabatana|pistola|rifle|longbow|shortbow|crossbow/i.test(a.name || '') ? 'ranged' : 'melee';
}
[['Bola de Fogo','Fireball','explosão de fogo em área, 3º nível'],['Mísseis Mágicos','Magic Missile','dardos de força que acertam sempre'],['Curar Ferimentos','Cure Wounds','cura por toque'],['Escudo Arcano','Shield','reação +5 CA'],['Golpe Certeiro','True Strike','truque de ataque com arma'],['Proteção contra Lâminas','Blade Ward','truque defensivo'],['Duelo Compelido','Compelled Duel','força duelo, concentração'],['Destruição Cauterizante','Searing Smite','dano de fogo contínuo'],['Favor Divino','Divine Favor','dano radiante extra nos ataques'],['Bênção','Bless','+1d4 em ataques e resistências'],['Sono','Sleep','derruba criaturas fracas'],['Detectar Magia','Detect Magic','sentir magia ao redor'],['Passo Nebuloso','Misty Step','teleporte curto'],['Invisibilidade','Invisibility'],['Relâmpago','Lightning Bolt'],['Contramágica','Counterspell'],['Dissipar Magia','Dispel Magic'],['Voo','Fly'],['Polimorfia','Polymorph'],['Revivificar','Revivify'],['Muralha de Fogo','Wall of Fire'],['Desintegrar','Disintegrate'],['Desejo','Wish'],['Raio Místico','Eldritch Blast','truque assinatura do bruxo'],['Danação','Hex','maldição do bruxo'],['Luz','Light'],['Mão Mágica','Mage Hand'],['Prestidigitação','Prestidigitation'],['Orientação','Guidance'],['Chama Sagrada','Sacred Flame'],['Espada Flamejante','Flame Blade'],['Armadura de Agathys','Armor of Agathys'],['Palavra Curativa','Healing Word'],['Restauração Menor','Lesser Restoration'],['Proteção contra o Mal e o Bem','Protection from Evil and Good'],['Escudo da Fé','Shield of Faith']]
 .forEach(([pt,en,s])=>add('Magia',pt,en,'spells',s||'Magia do D&D 2024.'));
[['Espada Longa','Longsword'],['Arco Longo','Longbow'],['Armadura de Placas','Plate Armor'],['Escudo','Shield'],['Poção de Cura','Potion of Healing'],['Manto de Proteção','Cloak of Protection'],['Anel de Proteção','Ring of Protection'],['Botas Aladas','Winged Boots'],['Bolsa de Carga','Bag of Holding'],['Espada Flamejante (item)','Flame Tongue']]
 .forEach(([pt,en])=>add('Item',pt,en,'items','Item/equipamento.'));
[['Goblin','Goblin'],['Dragão Vermelho Adulto','Adult Red Dragon'],['Beholder','Beholder'],['Lich','Lich'],['Vampiro','Vampire'],['Tarrasque','Tarrasque'],['Esqueleto','Skeleton'],['Zumbi','Zombie'],['Ogro','Ogre'],['Mímico','Mimic']]
 .forEach(([pt,en])=>add('Monstro',pt,en,'bestiary','Criatura do Manual dos Monstros.'));
const CLASSES = ['Artífice','Bárbaro','Bardo','Bruxo','Clérigo','Druida','Feiticeiro','Guerreiro','Ladino','Mago','Monge','Paladino','Patrulheiro'];
const SUBCLASSES = { 'Paladino':['Devoção','Glória','Vingança','Anciões'], 'Guerreiro':['Campeão','Mestre de Batalha','Cavaleiro Místico','Guerreiro Psíquico'], 'Mago':['Abjuração','Adivinhação','Evocação','Ilusão'], 'Clérigo':['Vida','Luz','Enganação','Guerra'], 'Ladino':['Assassino','Ladrão','Trapaceiro Arcano','Faca da Alma'], 'Bárbaro':['Berserker','Coração Selvagem','Árvore do Mundo','Fanático'], 'Bardo':['Dança','Conhecimento','Glamour','Valor'], 'Bruxo':['Arquifada','Celestial','Ínfero','Grande Antigo'], 'Druida':['Lua','Terra','Estrelas','Mar'], 'Feiticeiro':['Dracônico','Magia Selvagem','Aberrante','Relógio'], 'Monge':['Mão Aberta','Sombras','Elementos','Misericórdia'], 'Patrulheiro':['Caçador','Mestre das Feras','Andarilho Feérico','Perseguidor Sombrio'], 'Artífice':['Alquimista','Armeiro','Artilheiro','Ferreiro de Batalha'] };
const SPECIES = ['Humano','Elfo','Anão','Halfling','Gnomo','Meio-Orc','Tiefling','Draconato','Aasimar','Golias'];
const BACKGROUNDS = ['Acólito','Artesão','Artista','Camponês','Charlatão','Criminoso','Eremita','Escriba','Guarda','Guia','Marinheiro','Mercador','Nobre','Sábio','Soldado','Viajante'];
const SKILLS = [['Acrobacia','dex'],['Arcanismo','int'],['Atletismo','str'],['Atuação','cha'],['Enganação','cha'],['Furtividade','dex'],['História','int'],['Intimidação','cha'],['Intuição','wis'],['Investigação','int'],['Lidar com Animais','wis'],['Medicina','wis'],['Natureza','int'],['Percepção','wis'],['Persuasão','cha'],['Prestidigitação','dex'],['Religião','int'],['Sobrevivência','wis']];
const ABILITIES = [['str','Força'],['dex','Destreza'],['con','Constituição'],['int','Inteligência'],['wis','Sabedoria'],['cha','Carisma']];
