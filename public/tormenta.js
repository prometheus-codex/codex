// CODEX — modo Tormenta 20 (cliente): divisão de sistema logo ao
// entrar, fichas próprias de Tormenta 20 (atributos que já são o
// modificador, PV/PM, perícias, poderes, magias e itens), criação
// guiada básica, rolagens no padrão do sistema e biblioteca resumida
// com descrições próprias. Campanhas, mapa e chat são os mesmos do
// site (reaproveitados): abrir uma campanha entra no mapa/gaveta de
// sempre e as rolagens caem no feed dela.
//
// Licença: nomes e números de regra + resumos escritos por nós; nada
// de texto de livro. Tormenta e Tormenta20 são marcas da Jambô Editora;
// isto é ferramenta de fã, sem vínculo oficial.
(function () {
  'use strict';
  var ATTRS = [['for', 'Força'], ['des', 'Destreza'], ['con', 'Constituição'],
    ['int', 'Inteligência'], ['sab', 'Sabedoria'], ['car', 'Carisma']];
  var SKILLS = [
    ['Acrobacia', 'des'], ['Adestramento', 'car'], ['Atletismo', 'for'],
    ['Atuação', 'car'], ['Cavalgar', 'des'], ['Conhecimento', 'int'],
    ['Cura', 'sab'], ['Diplomacia', 'car'], ['Enganação', 'car'],
    ['Fortitude', 'con'], ['Furtividade', 'des'], ['Guerra', 'int'],
    ['Iniciativa', 'des'], ['Intimidação', 'car'], ['Intuição', 'sab'],
    ['Investigação', 'int'], ['Jogatina', 'car'], ['Ladinagem', 'des'],
    ['Luta', 'for'], ['Misticismo', 'int'], ['Nobreza', 'int'],
    ['Ofício', 'int'], ['Percepção', 'sab'], ['Pilotagem', 'des'],
    ['Pontaria', 'des'], ['Reflexos', 'des'], ['Religião', 'sab'],
    ['Sobrevivência', 'sab'], ['Vontade', 'sab']];
  // PV inicial / PV por nível / PM por nível / atributo-chave / perícias
  // fixas / quantas escolhe na lista da classe.
  var CLASSES = {
    'Arcanista': { hp: 8, hpLevel: 2, pm: 6, key: 'int', fixed: ['Misticismo', 'Vontade'], choose: 1,
      list: ['Conhecimento', 'Iniciativa', 'Ofício', 'Percepção'],
      summary: 'Mestre da magia arcana (bruxo, feiticeiro ou mago): mais PM do jogo, PV baixos.' },
    'Bárbaro': { hp: 24, hpLevel: 6, pm: 3, key: '', fixed: ['Fortitude', 'Luta'], choose: 4,
      list: ['Adestramento', 'Atletismo', 'Cavalgar', 'Iniciativa', 'Intimidação', 'Ofício', 'Percepção', 'Pontaria', 'Sobrevivência'],
      summary: 'Fúria e o maior PV do jogo: aguenta a linha de frente batendo forte.' },
    'Bardo': { hp: 12, hpLevel: 3, pm: 4, key: 'car', fixed: ['Atuação', 'Reflexos'], choose: 6,
      list: ['Acrobacia', 'Cavalgar', 'Conhecimento', 'Diplomacia', 'Enganação', 'Furtividade', 'Iniciativa', 'Intuição', 'Investigação', 'Jogatina', 'Ladinagem', 'Luta', 'Misticismo', 'Nobreza', 'Percepção', 'Pontaria', 'Religião', 'Vontade'],
      summary: 'Artista e conjurador: inspira o grupo e conhece um pouco de tudo.' },
    'Bucaneiro': { hp: 16, hpLevel: 4, pm: 3, key: '', fixed: ['Reflexos'], fixedChoice: ['Luta', 'Pontaria'], choose: 4,
      list: ['Acrobacia', 'Atletismo', 'Atuação', 'Enganação', 'Fortitude', 'Furtividade', 'Iniciativa', 'Intimidação', 'Jogatina', 'Luta', 'Ofício', 'Percepção', 'Pilotagem', 'Pontaria'],
      summary: 'Espadachim audacioso: Carisma na Defesa e sorte nos momentos certos.' },
    'Caçador': { hp: 16, hpLevel: 4, pm: 4, key: '', fixed: ['Sobrevivência'], fixedChoice: ['Luta', 'Pontaria'], choose: 6,
      list: ['Adestramento', 'Atletismo', 'Cavalgar', 'Cura', 'Fortitude', 'Furtividade', 'Iniciativa', 'Investigação', 'Luta', 'Ofício', 'Percepção', 'Pontaria', 'Reflexos'],
      summary: 'Rastreador e caçador de presas marcadas, mestre de armadilhas.' },
    'Cavaleiro': { hp: 20, hpLevel: 5, pm: 3, key: '', fixed: ['Fortitude', 'Luta'], choose: 2,
      list: ['Adestramento', 'Atletismo', 'Cavalgar', 'Diplomacia', 'Guerra', 'Iniciativa', 'Intimidação', 'Nobreza', 'Percepção', 'Vontade'],
      summary: 'Protetor de armadura pesada, código de honra e postura de baluarte.' },
    'Clérigo': { hp: 16, hpLevel: 4, pm: 5, key: 'sab', fixed: ['Religião', 'Vontade'], choose: 2,
      list: ['Conhecimento', 'Cura', 'Diplomacia', 'Fortitude', 'Iniciativa', 'Intuição', 'Luta', 'Misticismo', 'Nobreza', 'Ofício', 'Percepção'],
      summary: 'Devoto de uma divindade: magia divina, cura e presença em combate.' },
    'Druida': { hp: 16, hpLevel: 4, pm: 4, key: 'sab', fixed: ['Sobrevivência', 'Vontade'], choose: 4,
      list: ['Adestramento', 'Atletismo', 'Cavalgar', 'Conhecimento', 'Cura', 'Fortitude', 'Iniciativa', 'Intuição', 'Luta', 'Misticismo', 'Ofício', 'Percepção', 'Religião'],
      summary: 'Devoto da natureza: empatia com animais e magias de fera e planta.' },
    'Guerreiro': { hp: 20, hpLevel: 5, pm: 3, key: '', fixed: ['Fortitude'], fixedChoice: ['Luta', 'Pontaria'], choose: 2,
      list: ['Adestramento', 'Atletismo', 'Cavalgar', 'Guerra', 'Iniciativa', 'Intimidação', 'Luta', 'Ofício', 'Percepção', 'Pontaria', 'Reflexos'],
      summary: 'Especialista em armas: Ataque Especial gasta PM pra acertar e doer mais.' },
    'Inventor': { hp: 12, hpLevel: 3, pm: 4, key: '', fixed: ['Ofício', 'Vontade'], choose: 4,
      list: ['Conhecimento', 'Cura', 'Diplomacia', 'Fortitude', 'Iniciativa', 'Investigação', 'Luta', 'Misticismo', 'Ofício', 'Percepção', 'Pilotagem', 'Pontaria'],
      summary: 'Engenhocas, alquimia e protótipos: Inteligência resolvendo o problema.' },
    'Ladino': { hp: 12, hpLevel: 3, pm: 4, key: '', fixed: ['Ladinagem', 'Reflexos'], choose: 8,
      list: ['Acrobacia', 'Atletismo', 'Atuação', 'Cavalgar', 'Conhecimento', 'Diplomacia', 'Enganação', 'Furtividade', 'Iniciativa', 'Intimidação', 'Intuição', 'Investigação', 'Jogatina', 'Luta', 'Nobreza', 'Ofício', 'Percepção', 'Pontaria'],
      summary: 'Rei das perícias, ataque furtivo e evasão contra explosões.' },
    'Lutador': { hp: 20, hpLevel: 5, pm: 3, key: '', fixed: ['Fortitude', 'Luta'], choose: 4,
      list: ['Acrobacia', 'Adestramento', 'Atletismo', 'Cavalgar', 'Enganação', 'Furtividade', 'Iniciativa', 'Intimidação', 'Ofício', 'Percepção', 'Pontaria', 'Reflexos'],
      summary: 'Briga de mãos vazias: soco que vale por arma e golpe extra.' },
    'Nobre': { hp: 16, hpLevel: 4, pm: 4, key: '', fixed: ['Vontade'], fixedChoice: ['Diplomacia', 'Intimidação'], choose: 4,
      list: ['Cavalgar', 'Conhecimento', 'Diplomacia', 'Enganação', 'Guerra', 'Iniciativa', 'Intimidação', 'Intuição', 'Investigação', 'Jogatina', 'Luta', 'Nobreza', 'Ofício', 'Percepção', 'Pontaria'],
      summary: 'Líder e negociador: palavras que movem a mesa e o campo de batalha.' },
    'Paladino': { hp: 20, hpLevel: 5, pm: 3, key: 'car', fixed: ['Luta', 'Vontade'], choose: 2,
      list: ['Adestramento', 'Atletismo', 'Cavalgar', 'Cura', 'Diplomacia', 'Fortitude', 'Guerra', 'Iniciativa', 'Intuição', 'Nobreza', 'Percepção', 'Religião'],
      summary: 'Guerreiro sagrado abençoado: golpe divino e cura pelas mãos.' },
    'Frade': { hp: 12, hpLevel: 3, pm: 6, key: 'sab', fixed: ['Religião', 'Vontade'], choose: 4,
      list: ['Adestramento', 'Atuação', 'Conhecimento', 'Cura', 'Diplomacia', 'Fortitude', 'Guerra', 'Iniciativa', 'Intimidação', 'Intuição', 'Investigação', 'Misticismo', 'Nobreza', 'Ofício', 'Percepção'],
      summary: 'Devoto andarilho (Deuses de Arton): magias divinas e fé vivida na estrada.' },
    'Treinador': { hp: 12, hpLevel: 3, pm: 4, key: '', fixed: ['Adestramento', 'Vontade'], choose: 4,
      list: ['Atletismo', 'Cavalgar', 'Diplomacia', 'Guerra', 'Iniciativa', 'Intimidação', 'Intuição', 'Luta', 'Ofício', 'Percepção', 'Pontaria', 'Reflexos', 'Religião', 'Sobrevivência'],
      summary: 'Herói e seu melhor amigo animal, que evolui e aprende truques.' },
    'Ginete (variante do Treinador)': { hp: 16, hpLevel: 4, pm: 4, key: '', fixed: ['Cavalgar', 'Reflexos'], choose: 2,
      list: ['Adestramento', 'Atletismo', 'Diplomacia', 'Fortitude', 'Guerra', 'Iniciativa', 'Luta', 'Ofício', 'Percepção', 'Sobrevivência'],
      summary: 'Variante do treinador focada em montaria: cavaleiro e montaria como um só.' }
  };
  var RACES = [
    ['Humano', 'Versátil: +1 em três atributos à escolha e um poder ou perícia extra.'],
    ['Anão', 'Robusto e teimoso: Constituição e Sabedoria altas, visão no escuro e resistência.'],
    ['Dahllan', 'Descendente de dríade: Sabedoria e Destreza, ligada às plantas e à natureza.'],
    ['Elfo', 'Gracioso e longevo: Inteligência e Destreza, sentidos aguçados e magia no sangue.'],
    ['Goblin', 'Pequeno, esperto e engenhoso: Destreza e Inteligência, sempre com um truque.'],
    ['Lefou', 'Tocada pela Tormenta: atributos variados e poderes estranhos da corrupção.'],
    ['Minotauro', 'Força e presença de touro: chifres, faro e memória de labirinto.'],
    ['Qareen', 'Descendente de gênios: Carisma alto e desejos que viram magia.'],
    ['Golem', 'Construto de pedra/metal: corpo resistente, sem precisar comer ou dormir.'],
    ['Hynne', 'Pequeno e sortudo: Destreza e Carisma, difícil de acertar e de pegar.'],
    ['Kliren', 'Meio-gnomo curioso: Inteligência afiada e talento pra engenhocas.'],
    ['Medusa', 'Olhar que atordoa e cabelos de serpente: presença perigosa e veneno.'],
    ['Osteon', 'Esqueleto consciente: não respira nem sangra, memória de outra vida.'],
    ['Sereia/Tritão', 'Povo do mar: nada como peixe e canta pra encantar.'],
    ['Sílfide', 'Fada minúscula e voadora: asas, brilho e magia feérica.'],
    ['Suraggel', 'Descendente celestial (aggelus) ou infernal (sulfure): luz ou sombra no sangue.'],
    ['Trog', 'Réptil das cavernas: escamas, faro e mau cheiro defensivo.']
  ];
  var ORIGINS = ['Acólito', 'Amigo dos Animais', 'Amnésico', 'Aristocrata',
    'Artesão', 'Artista', 'Assistente de Laboratório', 'Batedor', 'Capanga',
    'Charlatão', 'Circense', 'Criminoso', 'Curandeiro', 'Eremita',
    'Escravo', 'Estudioso', 'Fazendeiro', 'Forasteiro', 'Gladiador',
    'Guarda', 'Herdeiro', 'Herói Camponês', 'Marujo', 'Membro de Guilda',
    'Mercador', 'Minerador', 'Nômade', 'Pivete', 'Refugiado', 'Selvagem',
    'Soldado', 'Taverneiro', 'Trabalhador'];
  // Biblioteca resumida: nome, categoria, selo e resumo próprio.
  var LIB = [];
  RACES.forEach(function (r) { LIB.push({ cat: 'Raça', name: r[0], tag: 'raça', summary: r[1] }); });
  Object.keys(CLASSES).forEach(function (n) {
    var c = CLASSES[n];
    LIB.push({ cat: 'Classe', name: n, tag: 'PV ' + c.hp + ' · PM ' + c.pm + '/nível' + (c.source ? ' · ' + c.source : ''),
      summary: c.summary + ' Perícias fixas: ' + c.fixed.join(', ') +
        (c.fixedChoice ? ' e 1 entre ' + c.fixedChoice.join(' ou ') : '') +
        ' + ' + c.choose + ' da lista da classe.' });
  });
  ORIGINS.forEach(function (o) {
    LIB.push({ cat: 'Origem', name: o, tag: 'origem',
      summary: 'O que o herói fazia antes de aventurar: escolha dois benefícios (perícias e/ou poderes gerais) da lista da origem e comece com os itens dela.' });
  });
  [
    ['Poder: Ataque Poderoso', 'geral', 'Sem custo em PM: −2 no ataque corpo a corpo, +5 no dano (pré-requisito Força 1+).'],
    ['Poder: Arquearia', 'geral', 'Bônus em ataques e dano com armas de distância.'],
    ['Poder: Acuidade com Arma', 'geral', 'Usa Destreza no lugar de Força com armas leves.'],
    ['Poder: Combate Defensivo', 'geral', 'Sacrifica ataque pra aumentar a Defesa na rodada.'],
    ['Poder: Esquiva', 'geral', 'Bônus de Defesa e Reflexos contra quem você vê.'],
    ['Poder: Fortitude Maior', 'geral', 'Mais PV e resistência a efeitos do corpo.'],
    ['Poder: Vontade de Ferro', 'geral', 'Mente firme: bônus em Vontade e contra medo.'],
    ['Poder: Reflexos Rápidos', 'geral', 'Reação ágil: bônus em Reflexos e Iniciativa.'],
    ['Poder: Foco em Perícia', 'geral', 'Especialista: bônus alto numa perícia escolhida.'],
    ['Poder: Sortudo', 'geral', 'Gasta PM pra rolar de novo um teste recém-feito.'],
    ['Poder: Heroísmo', 'geral', 'PM temporários quando a situação aperta.'],
    ['Poder: Magia Acelerada', 'geral', '+4 PM para mudar a execução da magia para ação livre.'],
    ['Poder: Elevar Magia', 'geral', 'CD das suas magias aumenta gastando PM.'],
    ['Poder: Foco em Magia', 'geral', 'Uma magia escolhida custa menos PM.'],
    ['Poder: Parceiro', 'geral', 'Um aliado (animal, montaria ou ajudante) que age com você.'],
    ['Poder: Montaria', 'geral', 'Cavalgar melhor e bônus montado em combate.'],
    ['Poder: Saque Rápido', 'geral', 'Saca e guarda itens sem gastar ação.'],
    ['Poder: Sentidos Aguçados', 'geral', 'Percepção afiada e faro pra perigo.'],
    ['Poder: Resistência a Energia', 'geral', 'Reduz dano de um tipo de energia escolhido.'],
    ['Poder: Torcida', 'geral', 'A plateia/aliados empurram seus testes sociais.']
  ].forEach(function (p) {
    var info = window.CODEX_CHOICES
      ? CODEX_CHOICES.powerCategoryInfo(p[1])
      : { key: 'geral', icon: '⭐', label: 'Poderes Gerais' };
    LIB.push({ cat: 'Poder', name: p[0].replace('Poder: ', ''),
      tag: info.icon + ' ' + info.label, powerCat: info.key, summary: p[2] });
  });
  [
    ['Armadura Arcana', 1, 'arcana', 'Campo de força que aumenta sua Defesa por horas.'],
    ['Mísseis Mágicos', 1, 'arcana', 'Projéteis de energia que acertam sem teste de ataque.'],
    ['Sono', 1, 'arcana', 'Faz criaturas fracas caírem em sono mágico.'],
    ['Toque Chocante', 1, 'arcana', 'Descarga elétrica pelo toque, forte contra metal.'],
    ['Escudo Arcano', 1, 'arcana', 'Barreira invisível que bloqueia ataques e mísseis.'],
    ['Curar Ferimentos', 1, 'divina', 'Fecha feridas e devolve PV a um aliado.'],
    ['Bênção', 1, 'divina', 'Aliados ganham bônus em ataques e resistência.'],
    ['Comando', 1, 'divina', 'Uma palavra de ordem que o alvo obedece por instantes.'],
    ['Detectar Ameaças', 1, 'divina', 'Sente perigo e intenção hostil por perto.'],
    ['Arma Mágica', 1, 'arcana/divina', 'Arma ganha bônus mágico de ataque e dano.'],
    ['Bola de Fogo', 3, 'arcana', 'Explosão de chamas em área: Reflexos reduz à metade.'],
    ['Relâmpago', 3, 'arcana', 'Linha de eletricidade que atravessa fileiras.'],
    ['Voo', 3, 'arcana', 'O alvo voa por minutos, sem asas.'],
    ['Dissipar Magia', 3, 'arcana/divina', 'Encerra efeitos mágicos em andamento.'],
    ['Curar Ferimentos Maior', 3, 'divina', 'Cura pesada pra tirar aliado da beira da morte.'],
    ['Proteção contra Energia', 3, 'divina', 'Resistência forte a um tipo de energia.'],
    ['Muralha de Fogo', 4, 'arcana', 'Parede de chamas que queima quem atravessa.'],
    ['Teletransporte', 5, 'arcana', 'Some daqui e aparece num lugar conhecido.'],
    ['Ressurreição', 5, 'divina', 'Traz um morto de volta, a custo alto.'],
    ['Desejo', 5, 'arcana', 'A magia que reescreve a realidade — com preço.']
  ].forEach(function (s) {
    LIB.push({ cat: 'Magia', name: s[0], tag: s[1] + 'º círculo · ' + s[2] +
      ' · ' + s[1] + ' PM', summary: s[3], circle: s[1], type: s[2] });
  });
  [
    ['Espada longa', 'arma', '1d8, crítico 19/x2. A clássica do cavaleiro.'],
    ['Machado de batalha', 'arma', '1d8, crítico 20/x3. Pesado e brutal.'],
    ['Arco longo', 'arma', '1d8, crítico 20/x3, alcance longo. Exige as duas mãos.'],
    ['Besta leve', 'arma', '1d8, crítico 19/x2. Recarrega com ação de movimento.'],
    ['Adaga', 'arma', '1d4, crítico 19/x2. Leve, escondível e arremessável.'],
    ['Cajado', 'arma', '1d6, crítico 20/x2. Foco de conjurador e bordão.'],
    ['Armadura de couro', 'armadura', 'Defesa +2, leve e silenciosa.'],
    ['Cota de malha', 'armadura', 'Defesa +5, média, penalidade em furtividade.'],
    ['Armadura completa', 'armadura', 'Defesa +10, pesada: o tanque de guerra.'],
    ['Escudo leve', 'escudo', 'Defesa +1, mão ainda útil pra itens.'],
    ['Escudo pesado', 'escudo', 'Defesa +2, ocupa a mão.'],
    ['Poção de cura', 'item', 'Recupera PV ao beber; o clássico salva-vidas.'],
    ['Kit de aventureiro', 'item', 'Mochila, corda, tochas e o básico da estrada.'],
    ['Símbolo sagrado', 'item', 'Foco divino pra clérigos e paladinos.'],
    ['Grimório', 'item', 'Livro de magias do mago: sem ele, sem preparar.']
  ].forEach(function (i) { LIB.push({ cat: 'Item', name: i[0], tag: i[1], summary: i[2] }); });
  [
    ['Teste de perícia', 'regra', '1d20 + metade do nível + atributo; treinada soma +2 (1º–6º), +4 (7º–14º) ou +6 (15º+).'],
    ['Atributos', 'regra', 'O valor já é o modificador: 0 é a média humana. Criação com 10 pontos (1 custa 1, 2 custa 2, 3 custa 4, 4 custa 7; −1 devolve 1).'],
    ['PV e PM', 'regra', 'PV: inicial da classe + Constituição, depois PV/nível + Constituição. PM: PM/nível × nível (+ atributo-chave se conjura).'],
    ['Defesa', 'regra', '10 + Destreza + armadura + escudo + outros. Armadura pesada não soma Destreza e reduz o deslocamento em 3m.'],
    ['CD de magia', 'regra', '10 + metade do nível + atributo-chave. Aprimoramentos custam PM extra, até seu nível na classe.'],
    ['Descanso', 'regra', 'Noite de sono recupera 1 PV e 1 PM por nível; condições ruins recuperam metade.'],
    ['Crítico', 'regra', 'Rolagem dentro da margem de ameaça confirma e multiplica os dados de dano pelo multiplicador da arma.'],
    ['Condições', 'regra', 'Abalado, caído, desprevenido, fatigado etc. impõem penalidades — anote na ficha e confira com o mestre.']
  ].forEach(function (r) { LIB.push({ cat: 'Regra', name: r[0], tag: r[1], summary: r[2] }); });

  // Biblioteca completa (public/t20-data.js): quando presente, ela
  // substitui a resumida acima — raças/classes/origens/poderes/magias/
  // itens/ameaças/deuses/regras com explicação própria de funcionamento.
  var T20D = window.T20_DATA || null;
  function dataSummary(x) {
    return x.summary || x.description || x.desc || '';
  }
  if (T20D) {
    if (Array.isArray(T20D.classes) && T20D.classes.length) {
      var dataClasses = {};
      T20D.classes.forEach(function (c) {
        dataClasses[c.name] = Object.assign({}, CLASSES[c.name] || {}, c, {
          hp: c.hp || (CLASSES[c.name] || {}).hp || 12,
          hpLevel: c.hpLevel || (CLASSES[c.name] || {}).hpLevel || 3,
          pm: c.pm != null ? c.pm : ((CLASSES[c.name] || {}).pm || 3),
          key: c.key != null ? c.key : ((CLASSES[c.name] || {}).key || ''),
          fixed: c.fixed || (CLASSES[c.name] || {}).fixed || [],
          choose: c.choose != null ? c.choose : ((CLASSES[c.name] || {}).choose || 2),
          list: c.list || (CLASSES[c.name] || {}).list || [],
          summary: dataSummary(c) || (CLASSES[c.name] || {}).summary || ''
        });
      });
      CLASSES = dataClasses;
    }
    if (Array.isArray(T20D.races) && T20D.races.length) {
      RACES = T20D.races.map(function (r) {
        return [r.name, dataSummary(r)];
      });
    }
    if (Array.isArray(T20D.origins) && T20D.origins.length) {
      ORIGINS = T20D.origins.map(function (o) { return o.name || o; });
    }
    LIB = [];
    (T20D.races || []).forEach(function (r) {
      LIB.push({ cat: 'Raça', name: r.name, tag: [r.size, r.source].filter(Boolean).join(' · ') || 'raça',
        summary: dataSummary(r), raw: r });
    });
    (T20D.classes || []).forEach(function (c) {
      LIB.push({ cat: 'Classe', name: c.name,
        tag: 'PV ' + c.hp + ' · PM ' + c.pm + '/nível',
        summary: dataSummary(c), raw: c });
    });
    (T20D.origins || []).forEach(function (o) {
      if (typeof o === 'string') o = { name: o };
      LIB.push({ cat: 'Origem', name: o.name, tag: o.source || 'origem',
        summary: dataSummary(o), raw: o });
    });
    (T20D.powers || []).forEach(function (x) {
      var info = window.CODEX_CHOICES
        ? CODEX_CHOICES.powerCategoryInfo(x.category) : null;
      LIB.push({ cat: 'Poder', name: x.name,
        powerCat: info ? info.key : x.category,
        tag: [info ? info.icon + ' ' + info.label : x.category,
          x.pm ? x.pm + ' PM' : '', x.action]
          .filter(Boolean).join(' · ') || 'poder',
        summary: dataSummary(x), raw: x });
    });
    (T20D.spells || []).forEach(function (x) {
      LIB.push({ cat: 'Magia', name: x.name,
        tag: [x.circle ? x.circle + 'º círculo' : '', x.type, x.school,
          (x.pm != null ? x.pm : x.circle) + ' PM'].filter(Boolean).join(' · '),
        summary: dataSummary(x), circle: x.circle || 1, type: x.type || '',
        raw: x });
    });
    (T20D.items || []).forEach(function (x) {
      LIB.push({ cat: 'Item', name: x.name,
        tag: [x.kind, x.price, x.damage, x.defense ? 'Defesa +' + x.defense : '']
          .filter(Boolean).join(' · ') || 'item',
        summary: dataSummary(x), raw: x });
    });
    (T20D.monsters || []).forEach(function (x) {
      LIB.push({ cat: 'Monstro', name: x.name,
        tag: ['ND ' + (x.nd != null ? x.nd : '?'), x.type, x.size,
          x.defense ? 'Defesa ' + x.defense : '', x.hp ? 'PV ' + x.hp : '']
          .filter(Boolean).join(' · '),
        summary: dataSummary(x), raw: x });
    });
    (T20D.gods || []).forEach(function (x) {
      LIB.push({ cat: 'Deus', name: x.name, tag: x.domain || x.portfolio || 'divindade',
        summary: dataSummary(x), raw: x });
    });
    (T20D.rules || []).forEach(function (x) {
      LIB.push({ cat: 'Regra', name: x.name, tag: x.tag || 'regra',
        summary: dataSummary(x), raw: x });
    });
  }
  function libDetail(e) {
    var r = e.raw || {}, out = [];
    function line(label, value) {
      if (value == null || value === '' ||
          (Array.isArray(value) && !value.length)) return;
      out.push('<div><b>' + E(label) + ':</b> ' +
        E(Array.isArray(value) ? value.join(', ') : value) + '</div>');
    }
    line('Atributos', r.attributes && typeof r.attributes === 'object'
      ? Object.keys(r.attributes).map(function (k) {
          return k.toUpperCase() + ' ' + fmt(r.attributes[k]);
        }).join(', ') : r.attributes);
    line('Tamanho/deslocamento', [r.size, r.speed].filter(Boolean).join(' · '));
    line('Perícias fixas', r.fixed);
    if (r.fixedChoice) line('Perícia fixa à escolha',
      '1 entre ' + r.fixedChoice.join(' ou '));
    line('Proficiências (além de simples/leves)', r.proficiencies);
    if (r.catalog) line('Fonte',
      'catálogo CODEX — definição da casa, confira no livro da sua mesa');
    if (r.alias) line('Também catalogado como', r.alias);
    if (r.choose != null) line('Escolhe', r.choose + ' perícias da lista');
    line('Lista de perícias', r.list);
    line('Benefícios', r.benefits);
    line('Poderes da origem', r.benefitNotes);
    line('Itens iniciais', r.items);
    line('Pré-requisito', r.prereq || r.prerequisite);
    line('Ação', r.action); line('Alcance/alvo', r.range || r.target);
    line('Duração', r.duration); line('Resistência', r.resistance);
    line('Preço', r.price); line('Dano/crítico',
      [r.damage, r.crit].filter(Boolean).join(' · '));
    line('Defesa/penalidade',
      [r.defense ? '+' + r.defense : '', r.penalty].filter(Boolean).join(' · '));
    line('PV/PM', [r.hp ? 'PV ' + r.hp : '', r.pm ? 'PM ' + r.pm : '']
      .filter(Boolean).join(' · '));
    line('Perícias', r.skills && typeof r.skills === 'object'
      ? Object.keys(r.skills).map(function (k) {
          return k + ' ' + fmt(r.skills[k]);
        }).join(', ') : r.skills);
    line('Tesouro', r.treasure);
    line('Deslocamento/sentidos', [r.speed, r.senses].filter(Boolean).join(' · '));
    if (r.cd) line('CD das habilidades especiais', '≈ ' + r.cd);
    line('Resistências', r.resistances);
    line('Imunidades', r.immunities);
    line('Vulnerabilidades', r.vulnerabilities);
    line('Obrigações da fé', r.obligations);
    var lists = [
      ['Traços', r.traits], ['Poderes de classe', r.features || r.classFeatures],
      ['Habilidades', r.abilities], ['Ataques', r.attacks],
      ['Aprimoramentos', r.enhancements], ['Poderes concedidos', r.grantedPowers]
    ];
    lists.forEach(function (pair) {
      if (!Array.isArray(pair[1]) || !pair[1].length) return;
      out.push('<div><b>' + E(pair[0]) + ':</b><ul>' + pair[1].map(function (x) {
        if (typeof x === 'string') return '<li>' + E(x) + '</li>';
        var title = x.name || x.text || '';
        var meta = [x.level ? 'nível ' + x.level : '',
          x.pm != null ? '+' + x.pm + ' PM' : '',
          x.bonus != null ? fmt(x.bonus) : '', x.damage || '']
          .filter(Boolean).join(' · ');
        return '<li><b>' + E(title) + '</b>' +
          (meta ? ' <span class="muted">(' + E(meta) + ')</span>' : '') +
          ((x.summary || x.description) && x.name
            ? ' — ' + E(x.summary || x.description) : '') + '</li>';
      }).join('') + '</ul></div>');
    });
    return out.length ? '<details class="hint"><summary>Como funciona</summary>' +
      out.join('') + '</details>' : '';
  }
  function applyLibToDraft(d, entry) {
    var r = entry.raw || {};
    if (entry.cat === 'Raça') {
      d.race = entry.name;
      d.raceTraits = (r.traits || r.abilities || []).map(function (x) {
        if (typeof x !== 'string') {
          return { name: x.name || '', description: x.summary || x.description || '' };
        }
        var i = x.indexOf(':');
        return i > 0 ? { name: x.slice(0, i).trim(),
          description: x.slice(i + 1).trim() }
          : { name: x, description: '' };
      }).filter(function (x) { return x.name; });
      if (r.size) d.size = r.size;
      if (r.speed) d.speed = r.speed;
    } else if (entry.cat === 'Classe') {
      d.className = entry.name;
      var feats = r.features || r.classFeatures || [];
      d.classFeatures = feats.filter(function (x) {
        return !x.level || x.level <= d.level;
      }).map(function (x) {
        return { name: x.name || '', level: x.level || 1,
          description: x.summary || x.description || '' };
      }).filter(function (x) { return x.name; });
    } else if (entry.cat === 'Origem') {
      d.origin = entry.name;
      var chosenBenefits = d.progressionChoices &&
        d.progressionChoices.originBenefits;
      d.originBenefits = chosenBenefits && chosenBenefits.length
        ? chosenBenefits.slice()
        : (r.benefits || []).map(function (x) {
            return typeof x === 'string' ? x : (x.name || '');
          }).filter(Boolean);
    } else if (entry.cat === 'Poder') {
      if (!d.powers.some(function (p) { return p.name === entry.name; })) {
        d.powers.push({ name: entry.name,
          kind: window.CODEX_CHOICES
            ? CODEX_CHOICES.powerCategory(r.category || entry.tag)
            : (r.category || entry.tag || 'geral'),
          pm: r.pm || 0, action: r.action || '', prereq: r.prereq || '',
          description: entry.summary });
      }
    } else if (entry.cat === 'Magia') {
      if (!d.spells.some(function (s) { return s.name === entry.name; })) {
        d.spells.push({ name: entry.name, circle: entry.circle || 1,
          pm: r.pm != null ? r.pm : (entry.circle || 1),
          type: entry.type || '', school: r.school || '',
          action: r.action || '', range: r.range || '',
          duration: r.duration || '', target: r.target || '',
          resistance: r.resistance || '',
          enhancements: (r.enhancements || []).map(function (x) {
            return typeof x === 'string' ? { pm: 1, text: x }
              : { pm: x.pm || 1, text: x.text || x.summary || x.name || '' };
          }),
          description: entry.summary });
      }
    } else if (entry.cat === 'Item') {
      d.items.push({ name: entry.name, qty: 1, kind: r.kind || '',
        price: r.price || '', weight: r.weight || '',
        weightKg: Number(r.weightKg) || 0, notes: entry.summary });
      if (r.damage && !d.attacks.some(function (a) { return a.name === entry.name; })) {
        d.attacks.push({ name: entry.name,
          skill: /arco|besta|funda|pistola|mosquete/i.test(entry.name)
            ? 'Pontaria' : 'Luta',
          bonus: 0, damage: r.damage, damageBonus: 0,
          crit: r.crit || '20/x2', range: r.range || '', notes: entry.summary });
      }
      var defNum = parseInt(r.defense, 10);
      if (!isNaN(defNum) && /armadura/i.test(r.kind || '')) {
        d.armorBonus = defNum;
        d.armorHeavy = !!r.heavy || /pesada/i.test(r.kind || '');
        d.armorPenalty = parseInt(r.penalty, 10) || 0;
      }
      if (!isNaN(defNum) && /escudo/i.test(r.kind || '')) {
        d.shieldBonus = defNum;
      }
    } else if (entry.cat === 'Deus') {
      d.deity = entry.name;
    }
  }

  var S = { view: 'chars', sheets: [], loaded: false, err: '', draft: null,
    draftId: null, saveState: '', lastRoll: null, libQ: '', libCat: '',
    libPowerCat: '', wizPowerCat: '',
    wizard: null, wizErr: '', creating: false, campMsg: '', gmCampaignId: null, libSub: '' };
  var saveTimer = null;

  function el(id) { return document.getElementById(id); }
  function E(s) { return window.esc ? esc(s) : String(s == null ? '' : s); }
  function apiCall(path, body) { return api(path, body); }
  function fmt(n) { return (n >= 0 ? '+' : '') + n; }
  function clsOf(d) { return CLASSES[d.className] || CLASSES['Guerreiro']; }
  function trainedBonus(level) { return level >= 15 ? 6 : level >= 7 ? 4 : 2; }
  function skillBonus(d, name) {
    var sk = SKILLS.find(function (s) { return s[0] === name; });
    if (!sk) return 0;
    return Math.floor(d.level / 2) + (d.attributes[sk[1]] || 0) +
      ((d.trained || []).includes(name) ? trainedBonus(d.level) : 0) +
      ((d.skillOther || {})[name] || 0);
  }
  function derived(d) {
    var c = clsOf(d), con = d.attributes.con || 0;
    var key = d.keyAttr || c.key;
    var load = (d.items || []).reduce(function (n, i) {
      return n + (Number(i.weightKg) || 0) * (i.qty || 0);
    }, 0);
    // Carga em espaços: 10 +2 por Força positiva (−1 por negativa).
    var loadCapacity = Math.max(0, 10 + ((d.attributes.for || 0) >= 0
      ? (d.attributes.for || 0) * 2 : (d.attributes.for || 0)));
    var hpF = Math.max(1, c.hp + con + (d.level - 1) * Math.max(1, c.hpLevel + con));
    var pmF = Math.max(0, c.pm * d.level + (key ? (d.attributes[key] || 0) : 0) + (d.pmBonus || 0));
    return { hpMax: d.hpMaxManual != null ? d.hpMaxManual : hpF,
      pmMax: d.pmMaxManual != null ? d.pmMaxManual : pmF, hpFormula: hpF,
      pmFormula: pmF, keyAttr: key,
      defense: 10 + (d.armorHeavy ? 0 : (d.attributes.des || 0)) +
        (Number(d.armorBonus) || 0) + (Number(d.shieldBonus) || 0) +
        (d.defenseOther || 0),
      spellDc: 10 + Math.floor(d.level / 2) + (key ? (d.attributes[key] || 0) : 0),
      pmLimit: Math.max(1, d.level + (d.pmLimitBonus || 0)),
      load: load, loadCapacity: loadCapacity,
      overloaded: load > loadCapacity };
  }
  function blankDraft() {
    return { name: '', race: 'Humano', className: 'Guerreiro', origin: '',
      deity: '', level: 1, attributes: { for: 2, des: 1, con: 2, int: 0, sab: 1, car: 0 },
      trained: ['Fortitude', 'Luta'], skillOther: {}, hpCur: 22, pmCur: 3,
      hpMaxManual: null, pmMaxManual: null, pmBonus: 0, armorBonus: 0,
      shieldBonus: 0, defenseOther: 0, armorHeavy: false, armorPenalty: 0,
      size: 'Médio', speed: '9m', keyAttr: '',
      attacks: [{ name: 'Espada longa', skill: 'Luta', bonus: 0, damage: '1d8',
        damageBonus: 2, crit: '19/x2', range: 'corpo a corpo', notes: '' }],
      powers: [], spells: [], items: [], tibares: 0, notes: '', campaignId: null,
      description: '', raceTraits: [], classFeatures: [], originBenefits: [],
      progressionChoices: {},
      conditions: [], resistances: [], vulnerabilities: [], immunities: [],
      tempHp: 0, pmLimitBonus: 0, portraitId: null };
  }
  function normalize(raw) {
    var d = Object.assign(blankDraft(), raw || {});
    d.attributes = Object.assign(blankDraft().attributes, (raw || {}).attributes || {});
    ['trained', 'attacks', 'powers', 'spells', 'items', 'raceTraits',
      'classFeatures', 'originBenefits', 'conditions', 'resistances',
      'vulnerabilities', 'immunities'].forEach(function (k) {
      if (!Array.isArray(d[k])) d[k] = [];
    });
    if (!d.skillOther || typeof d.skillOther !== 'object') d.skillOther = {};
    if (!d.progressionChoices || typeof d.progressionChoices !== 'object' ||
        Array.isArray(d.progressionChoices)) d.progressionChoices = {};
    if (window.CODEX_CHOICES) {
      d.powers.forEach(function (p) {
        p.kind = CODEX_CHOICES.powerCategory(p.kind || p.category || p.type);
      });
    }
    return d;
  }
  // ---------- escolhas obrigatórias + categorias de poder ----------
  function powerInfo(raw) {
    return window.CODEX_CHOICES ? CODEX_CHOICES.powerCategoryInfo(raw)
      : { key: raw || 'geral', label: raw || 'Poderes Gerais', icon: '⭐' };
  }
  function powerCat(raw) { return powerInfo(raw).key; }
  function addTrained(d, name) {
    if (name && SKILLS.some(function (s) { return s[0] === name; }) &&
        !d.trained.includes(name)) d.trained.push(name);
  }
  function removeTrained(d, name) {
    d.trained = d.trained.filter(function (x) { return x !== name; });
  }
  function addPowerByName(d, name, fallbackCat) {
    if (!name || d.powers.some(function (p) { return p.name === name; })) return;
    var entry = LIB.find(function (e) {
      return e.cat === 'Poder' && e.name === name;
    });
    if (entry) { applyLibToDraft(d, entry); return; }
    d.powers.push({ name: name, kind: powerCat(fallbackCat || 'geral'),
      pm: 0, action: '', prereq: '', description: '' });
  }
  function addSpellByName(d, name) {
    if (!name || d.spells.some(function (s) { return s.name === name; })) return;
    var entry = LIB.find(function (e) {
      return e.cat === 'Magia' && e.name === name;
    });
    if (entry) { applyLibToDraft(d, entry); return; }
    d.spells.push({ name: name, circle: 1, pm: 1, type: '', school: '',
      description: '' });
  }
  function addChoiceTrait(d, name, description) {
    d.raceTraits = d.raceTraits || [];
    var found = d.raceTraits.find(function (x) { return x.name === name; });
    if (found) found.description = description;
    else d.raceTraits.push({ name: name, description: description });
  }
  function parseRaceAttributeBonus(values) {
    var bonus = {};
    var byPt = { 'Força':'for', 'Destreza':'des', 'Constituição':'con',
      'Inteligência':'int', 'Sabedoria':'sab', 'Carisma':'car' };
    (values || []).forEach(function (value) {
      var combo = String(value).match(/\+(\d+)\s+([^ e]+)(?:\s+e\s+\+(\d+)\s+(.+))?/);
      if (combo && byPt[combo[2].trim()]) {
        bonus[byPt[combo[2].trim()]] =
          (bonus[byPt[combo[2].trim()]] || 0) + Number(combo[1]);
        if (combo[3] && byPt[combo[4].trim()]) {
          bonus[byPt[combo[4].trim()]] =
            (bonus[byPt[combo[4].trim()]] || 0) + Number(combo[3]);
        }
      } else if (byPt[value]) {
        bonus[byPt[value]] = (bonus[byPt[value]] || 0) + 1;
      }
    });
    return bonus;
  }
  // Bônus racial FIXO (o que não é escolha): lê o texto de atributos da
  // raça no catálogo ("Constituição +2, Sabedoria +1, Destreza −1") e
  // devolve {con:2, sab:1, des:-1}. Partes "à escolha"/"variados" ficam
  // de fora — essas entram pelo pop-up (raceAttributes).
  function fixedRaceBonus(raceName) {
    var bonus = {};
    var entry = LIB.find(function (e) {
      return e.cat === 'Raça' && e.name === raceName && e.raw;
    });
    var raw = entry && entry.raw ? entry.raw : {};
    // Catálogo atual traz attributeBonuses estruturado; usa ele direto.
    if (raw.attributeBonuses && typeof raw.attributeBonuses === 'object') {
      Object.keys(raw.attributeBonuses).forEach(function (k) {
        if (ATTRS.some(function (a) { return a[0] === k; })) {
          bonus[k] = Number(raw.attributeBonuses[k]) || 0;
        }
      });
      return bonus;
    }
    var text = String(raw.attributes || '');
    var byPt = { 'Força':'for', 'Destreza':'des', 'Constituição':'con',
      'Inteligência':'int', 'Sabedoria':'sab', 'Carisma':'car',
      'FOR':'for', 'DES':'des', 'CON':'con', 'INT':'int', 'SAB':'sab',
      'CAR':'car' };
    text.split(',').forEach(function (part) {
      var m = part.trim().match(
        /^(Força|Destreza|Constituição|Inteligência|Sabedoria|Carisma|FOR|DES|CON|INT|SAB|CAR)\s*([+\-−])\s*(\d+)$/);
      if (!m) return;
      var key = byPt[m[1]];
      bonus[key] = (bonus[key] || 0) +
        (m[2] === '+' ? 1 : -1) * Number(m[3]);
    });
    return bonus;
  }
  function applyT20ChoiceValues(d, values, opts) {
    opts = opts || {};
    d.progressionChoices = d.progressionChoices || {};
    var old = Object.assign({}, d.progressionChoices);
    Object.entries(values || {}).forEach(function (pair) {
      d.progressionChoices[pair[0]] = Array.isArray(pair[1])
        ? pair[1].slice() : pair[1];
    });
    var get = function (k) { return values[k] || []; };
    // Atributos raciais: na guiada entram no fim (junto do bônus fixo);
    // em ficha aberta, só ajusta a diferença se já havia escolha gravada,
    // pra nunca somar duas vezes numa ficha antiga.
    if (values.raceAttributes && !opts.guided && old.raceAttributes) {
      var before = parseRaceAttributeBonus(old.raceAttributes);
      var after = parseRaceAttributeBonus(values.raceAttributes);
      ATTRS.forEach(function (a) {
        d.attributes[a[0]] += (after[a[0]] || 0) - (before[a[0]] || 0);
      });
    }
    get('raceSkills').forEach(function (n) { addTrained(d, n); });
    get('racePower').forEach(function (n) { addPowerByName(d, n, 'geral'); });
    get('raceTormentaPower').forEach(function (n) {
      addPowerByName(d, n, 'tormenta');
    });
    get('raceMemorySkill').forEach(function (n) { addTrained(d, n); });
    get('raceMemoryPower').forEach(function (n) { addPowerByName(d, n, 'geral'); });
    get('raceWishSpell').concat(get('raceSpells')).forEach(function (n) {
      addSpellByName(d, n);
    });
    if (get('raceElement').length) {
      var resistance = get('raceElement')[0] + ' 10';
      d.resistances = (d.resistances || []).filter(function (x) {
        return !/^(Fogo|Frio|Eletricidade|Ácido) 10$/.test(x);
      });
      d.resistances.push(resistance);
      addChoiceTrait(d, 'Resistência Elemental', resistance);
    }
    [['raceDeformity','Deformidade'], ['raceChassis','Chassi'],
      ['raceEnergySource','Fonte de Energia'],
      ['racePurpose','Propósito de Criação'], ['raceNature','Natureza'],
      ['raceGifts','Dons'], ['raceTabu','Tabu'],
      ['raceBandTalents','Talentos do Bando']].forEach(function (pair) {
      if (get(pair[0]).length) {
        addChoiceTrait(d, pair[1], get(pair[0]).join(', '));
      }
    });
    if (get('raceSizeChoice').length) d.size = get('raceSizeChoice')[0];
    Object.keys(values || {}).filter(function (k) {
      return /^raceAbility\d+$/.test(k);
    }).forEach(function (k) {
      if (get(k).length) addChoiceTrait(d, 'Escolha da raça', get(k).join(', '));
    });
    // Perícias da classe: troca as gravadas sem apagar raça/origem.
    if (values.classFixedSkill || values.classSkills) {
      (old.classFixedSkill || []).concat(old.classSkills || [])
        .forEach(function (n) {
          if (!get('classFixedSkill').includes(n) &&
              !get('classSkills').includes(n)) removeTrained(d, n);
        });
      clsOf(d).fixed.forEach(function (n) { addTrained(d, n); });
      get('classFixedSkill').concat(get('classSkills'))
        .forEach(function (n) { addTrained(d, n); });
    }
    if (get('classPath').length) {
      var path = get('classPath')[0];
      d.keyAttr = path === 'Feiticeiro' ? 'car' : 'int';
      addChoiceTrait(d, 'Caminho do Arcanista', path +
        (path === 'Feiticeiro' ? ' (atributo-chave Carisma)'
          : path === 'Bruxo' ? ' (foco arcano; atributo-chave Inteligência)'
          : ' (grimório; atributo-chave Inteligência)'));
    }
    if (get('classSchools').length) {
      addChoiceTrait(d, 'Escolas de magia', get('classSchools').join(', '));
    }
    if (get('classDeity').length) d.deity = get('classDeity')[0];
    get('classGrantedPowers').forEach(function (n) {
      addPowerByName(d, n, 'concedido');
    });
    if (get('classPrototype').length) {
      addChoiceTrait(d, 'Protótipo', get('classPrototype').join(', '));
    }
    [['classPartner','Melhor amigo'], ['classMount','Montaria'],
      ['classMountTricks','Truques da montaria']].forEach(function (pair) {
      if (get(pair[0]).length) {
        addChoiceTrait(d, pair[1], get(pair[0]).join(', '));
      }
    });
    get('classPowers').forEach(function (n) { addPowerByName(d, n, 'geral'); });
    get('classSpells').forEach(function (n) { addSpellByName(d, n); });
    Object.keys(values || {}).forEach(function (k) {
      if (/^classPower\d+$/.test(k)) {
        get(k).forEach(function (n) { addPowerByName(d, n, 'geral'); });
      }
      if (/^classSpell\d+$/.test(k)) {
        get(k).forEach(function (n) { addSpellByName(d, n); });
      }
    });
    if (values.originBenefits) {
      (old.originBenefits || []).forEach(function (benefit) {
        if (get('originBenefits').includes(benefit)) return;
        var skill = benefit.replace(/\s+treinada$/i, '');
        if (/treinada$/i.test(benefit)) removeTrained(d, skill);
        if (/^Poder:\s*/i.test(benefit)) {
          var powerName = benefit.replace(/^Poder:\s*/i, '');
          d.powers = d.powers.filter(function (p) {
            return p.name !== powerName;
          });
        }
      });
      d.originBenefits = get('originBenefits').slice();
      get('originBenefits').forEach(function (benefit) {
        if (/treinada$/i.test(benefit)) {
          addTrained(d, benefit.replace(/\s+treinada$/i, ''));
        } else if (/^Poder:\s*/i.test(benefit)) {
          addPowerByName(d, benefit.replace(/^Poder:\s*/i, ''), 'geral');
        }
      });
    }
    return d;
  }
  function clearChoiceKeys(d, pattern) {
    d.progressionChoices = d.progressionChoices || {};
    Object.keys(d.progressionChoices).forEach(function (key) {
      if (pattern.test(key)) delete d.progressionChoices[key];
    });
  }
  function t20ChoiceDefs(d, opts) {
    opts = opts || {};
    if (!window.CODEX_CHOICES) return [];
    var defs = [];
    if (opts.race !== false) defs = defs.concat(CODEX_CHOICES.t20RaceChoices(d.race));
    if (opts.className !== false) {
      defs = defs.concat(CODEX_CHOICES.t20ClassChoices(d.className, {
        level: d.level, includeSpells: !!opts.includeSpells,
        schools: (d.progressionChoices || {}).classSchools || []
      }));
    }
    if (opts.origin !== false && d.origin) {
      defs = defs.concat(CODEX_CHOICES.t20OriginChoices(d.origin));
    }
    return defs;
  }
  function t20PendingChoices(d) {
    if (!window.CODEX_CHOICES || !d) return [];
    return CODEX_CHOICES.pending(t20ChoiceDefs(d),
      d.progressionChoices || {});
  }
  var lastChoiceOpen = { key: '', at: 0 };
  function openT20Choices(d, opts) {
    opts = opts || {};
    if (!window.CODEX_CHOICES || !d) return false;
    var signature = [d.race, d.className, d.origin, d.level,
      opts.focus || ''].join('|');
    var now = Date.now();
    if (lastChoiceOpen.key === signature && now - lastChoiceOpen.at < 900) {
      return true;
    }
    lastChoiceOpen = { key: signature, at: now };
    var defs = opts.defs || t20ChoiceDefs(d, opts);
    return CODEX_CHOICES.open({
      title: opts.title || ('Escolhas de ' + (d.name || 'Tormenta 20')),
      subtitle: opts.subtitle || (d.race + ' · ' + d.className +
        ' nível ' + d.level + (d.origin ? ' · ' + d.origin : '') +
        '. Aplicar grava na ficha.'),
      choices: defs,
      initial: d.progressionChoices || {},
      validate: CODEX_CHOICES.t20ValidateRace(d.race),
      secondaryLabel: opts.secondaryLabel,
      onSecondary: opts.onSecondary,
      onApply: function (values) {
        applyT20ChoiceValues(d, values, { guided: !!opts.guided });
        if (opts.onApply) opts.onApply(values);
        render();
        if (!opts.guided && S.draft === d) queueSave();
      },
      onCancel: opts.onCancel
    });
  }
  function campaignsList() {
    try { return (typeof campaigns !== 'undefined' && campaigns) || []; }
    catch (e) { return []; }
  }
  function load() {
    return apiCall('/api/tormenta').then(function (r) {
      S.sheets = r.sheets || []; S.loaded = true; S.err = '';
    }).catch(function (e) { S.err = e.message; S.loaded = true; });
  }

  // ---------- telas ----------
  function tabsHtml() {
    return [['chars', 'Personagens'], ['campaigns', 'Campanhas'],
      ['library', 'Biblioteca'], ['workshop', '🧪 Oficina'],
      ['gm', '🛡️ Escudo'], ['roller', 'Rolador livre']]
      .map(function (t) {
        return '<button type="button" class="' + (S.view === t[0] ? 'on' : '') +
          '" data-t20="view" data-view="' + t[0] + '">' + t[1] + '</button>';
      }).join('');
  }
  function render() {
    var host = el('t20Root');
    if (!host) return;
    var body = S.view === 'campaigns' ? campaignsHtml()
      : S.view === 'library' ? libraryHtml()
      : S.view === 'workshop' ? '<div id="t20WorkshopRoot"></div>'
      : S.view === 'gm' ? gmHtml()
      : S.view === 'roller' ? rollerHtml()
      : charsHtml();
    host.innerHTML = '<div class="tabs t20-tabs" role="tablist" aria-label="Tormenta 20">' +
      tabsHtml() + '</div>' + body;
    if (S.view === 'workshop') mountWorkshop();
    if (S.view === 'gm') mountGm();
  }
  function charsHtml() {
    if (S.wizard) return wizardHtml();
    if (S.draft) return editorHtml();
    var head = '<div class="card"><div class="card-head"><h2>⚔️ Meus personagens de Tormenta 20</h2>' +
      '<div class="row"><button type="button" data-t20="guided">🧭 Criação guiada</button>' +
      '<button type="button" class="ghost" data-t20="new">✏️ Do zero</button></div></div>';
    if (!S.loaded) return head + '<p class="muted">Carregando fichas...</p></div>';
    if (S.err) return head + '<p class="err">Não consegui carregar: ' + E(S.err) +
      '</p><button type="button" class="small ghost" data-t20="reload">Tentar de novo</button></div>';
    if (!S.sheets.length) {
      return head + '<p class="muted">Nenhum herói de Arton ainda. Monte o primeiro pela criação guiada.</p></div>';
    }
    return head + '<div class="grid g2">' + S.sheets.map(function (sh) {
      var d = normalize(sh.data), der = derived(d);
      return '<div class="card" style="margin:0"><h3>' + E(d.name) + '</h3>' +
        '<p class="muted">' + E(d.race) + ' · ' + E(d.className) + ' nível ' + d.level +
        (d.origin ? ' · ' + E(d.origin) : '') + '<br>Defesa ' + der.defense +
        ' · PV ' + d.hpCur + '/' + der.hpMax + ' · PM ' + d.pmCur + '/' + der.pmMax + '</p>' +
        '<div class="row"><button type="button" class="small" data-t20="open" data-id="' + sh.id + '">Abrir ficha</button>' +
        '<button type="button" class="small ghost" data-t20="del" data-id="' + sh.id + '">Apagar</button></div></div>';
    }).join('') + '</div></div>';
  }

  function t20Helpers() {
    return { api: apiCall, esc: E, campaigns: campaignsList,
      data: window.T20_DATA || null, draft: S.draft,
      applyToSheet: function (entry) {
        if (!S.draft) { alert('Abra uma ficha T20 primeiro.'); S.view = 'chars'; render(); return false; }
        if (entry.cat === 'Raça') clearChoiceKeys(S.draft, /^race/);
        if (entry.cat === 'Classe') clearChoiceKeys(S.draft, /^class/);
        if (entry.cat === 'Origem') clearChoiceKeys(S.draft, /^origin/);
        applyLibToDraft(S.draft, entry); queueSave(); render();
        if (['Raça', 'Classe', 'Origem'].includes(entry.cat)) {
          openT20Choices(S.draft, { includeSpells: true, focus: 'gm-' + entry.cat });
        }
        return true;
      },
      onUse: function (item) {
        var cats = { race: 'Raça', class: 'Classe', origin: 'Origem',
          power: 'Poder', spell: 'Magia', item: 'Item', monster: 'Monstro' };
        var dta = item.data || {};
        var entry = { cat: cats[item.kind] || 'Poder', name: item.name,
          summary: item.description || '', circle: dta.circle || 1,
          type: dta.type || '', raw: Object.assign({}, dta, {
            category: powerCat(dta.type), pm: dta.pm != null ? dta.pm : dta.pmCost,
            prereq: dta.prerequisite, action: dta.action || dta.execution,
            range: dta.range, duration: dta.duration,
            resistance: dta.resistance,
            enhancements: typeof dta.enhancements === 'string' && dta.enhancements
              ? dta.enhancements.split('\n').filter(Boolean).map(function (x) {
                  var m = x.match(/\+?(\d+)\s*PM[:\-]?\s*(.*)/i);
                  return m ? { pm: Number(m[1]), text: m[2] || x }
                    : { pm: 1, text: x };
                }) : dta.enhancements,
            traits: typeof dta.traits === 'string'
              ? dta.traits.split('\n').filter(Boolean) : dta.traits,
            features: typeof dta.abilities === 'string'
              ? dta.abilities.split('\n').filter(Boolean).map(function (x) {
                  return { name: x, level: 1, description: '' };
                }) : dta.abilities,
            benefits: typeof dta.benefits === 'string'
              ? dta.benefits.split('\n').filter(Boolean) : dta.benefits,
            kind: powerCat(dta.type), price: dta.price, weight: dta.weight,
            damage: dta.damage, crit: dta.crit, defense: dta.defenseBonus
          }) };
        if (entry.cat === 'Monstro') {
          try { sessionStorage.setItem('t20PendingMonster', JSON.stringify(entry.raw)); } catch (e) {}
          S.view = 'gm'; render(); return;
        }
        if (!S.draft) {
          alert('Abra uma ficha T20 primeiro, depois volte à Oficina e toque em Usar.');
          S.view = 'chars'; render(); return;
        }
        if (entry.cat === 'Raça') clearChoiceKeys(S.draft, /^race/);
        if (entry.cat === 'Classe') clearChoiceKeys(S.draft, /^class/);
        if (entry.cat === 'Origem') clearChoiceKeys(S.draft, /^origin/);
        applyLibToDraft(S.draft, entry); queueSave(); render();
        if (['Raça', 'Classe', 'Origem'].includes(entry.cat)) {
          openT20Choices(S.draft, { includeSpells: true,
            focus: 'homebrew-' + entry.cat });
        } else {
          alert('“' + item.name + '” entrou na ficha de ' + S.draft.name + '.');
        }
      },
      refresh: render };
  }
  function mountWorkshop() {
    var host = el('t20WorkshopRoot');
    if (!host) return;
    if (window.T20Homebrew && T20Homebrew.render) {
      T20Homebrew.render(host, t20Helpers());
    } else {
      host.innerHTML = '<div class="card"><h2>🧪 Oficina Tormenta 20</h2>' +
        '<p class="muted">Homebrew e comunidade T20 carregando...</p></div>';
    }
  }
  function gmHtml() {
    var camps = campaignsList().filter(function (c) {
      return c.status !== 'pending' && c.status !== 'denied';
    });
    if (!S.gmCampaignId && camps.length) {
      var own = camps.find(function (c) { return c.isOwner; }) || camps[0];
      S.gmCampaignId = own.id;
    }
    return '<div class="card"><h2>🛡️ Escudo do mestre — Tormenta 20</h2>' +
      '<p class="muted">Notas secretas, NPCs/ameaças, iniciativa e revelar. ' +
      'Segredo fica no servidor: jogador só vê o revelado.</p>' +
      '<label>Campanha</label><select id="t20GmCampaign">' +
      (camps.length ? camps.map(function (c) {
        return '<option value="' + c.id + '"' +
          (c.id === S.gmCampaignId ? ' selected' : '') + '>' + E(c.name) +
          (c.isOwner ? ' (você mestra)' : '') + '</option>';
      }).join('') : '<option value="">Nenhuma campanha</option>') +
      '</select><div id="t20GmRoot"></div></div>';
  }
  function mountGm() {
    var host = el('t20GmRoot');
    if (!host) return;
    if (!S.gmCampaignId) {
      host.innerHTML = '<p class="muted">Crie ou entre numa campanha primeiro.</p>';
      return;
    }
    if (window.T20GM && T20GM.render) {
      T20GM.render(host, S.gmCampaignId, t20Helpers());
      var pending = null;
      try {
        pending = JSON.parse(sessionStorage.getItem('t20PendingMonster') || 'null');
        if (pending) sessionStorage.removeItem('t20PendingMonster');
      } catch (e) {}
      if (pending && pending.name) {
        var token = '';
        try { token = sessionStorage.getItem('gmToken:' + S.gmCampaignId) || ''; } catch (e2) {}
        apiCall('/api/tormenta-gm/npcs', { campaignId: S.gmCampaignId,
          gmToken: token, npc: { name: pending.name,
            label: [pending.nd != null ? 'ND ' + pending.nd : '',
              pending.type, pending.size].filter(Boolean).join(' · '),
            hpMax: pending.hp || 10, hpCur: pending.hp || 10,
            pmMax: pending.pm || 0, pmCur: pending.pm || 0,
            defense: pending.defense || 10,
            initiativeBonus: (pending.skills && pending.skills.Iniciativa) || 0,
            attacks: (pending.attacks || []).map(function (a) {
              return typeof a === 'string'
                ? { name: a, bonus: 0, damage: '1d6' }
                : { name: a.name || 'Ataque', bonus: a.bonus || 0,
                    damage: a.damage || '1d6', crit: a.crit || '20/x2',
                    range: a.range || '', notes: a.summary || a.description || '' };
            }),
            notes: [pending.summary || pending.description || '',
              (pending.abilities || []).map(function (a) {
                return typeof a === 'string' ? a
                  : (a.name || '') + (a.summary || a.description
                    ? ': ' + (a.summary || a.description) : '');
              }).join('\n')].filter(Boolean).join('\n'),
            publicNotes: pending.summary || pending.description || '' } })
          .then(function () {
            if (window.T20GM && T20GM.refresh) T20GM.refresh();
            alert('“' + pending.name + '” entrou no Escudo T20.');
          }).catch(function (e) {
            alert('Não consegui colocar no Escudo (desbloqueie a senha e tente pela Biblioteca): ' + e.message);
          });
      }
    } else {
      host.innerHTML = '<p class="muted">Escudo T20 carregando...</p>';
    }
  }
  function campaignsHtml() {
    var list = campaignsList();
    var cards = list.length ? list.map(function (c) {
      var waiting = c.status === 'pending' || c.status === 'denied';
      return '<div class="card" style="margin:0"><h3>' + E(c.name) + '</h3>' +
        '<p class="muted">' + (c.isOwner ? 'Você é o mestre' : 'Mestre: ' + E(c.ownerName || '')) +
        ' · ' + (c.memberCount || 0) + ' jogador(es)' +
        (c.description ? '<br>' + E(c.description) : '') + '</p>' +
        (waiting
          ? '<p class="muted">' + (c.status === 'pending'
              ? '⏳ Aguardando aprovação do mestre' : '🚫 Pedido recusado pelo mestre') + '</p>'
          : '<div class="row"><button type="button" class="small" data-t20="camp-open" data-id="' + c.id +
            '">Entrar no mapa e chat →</button>' +
            '<button type="button" class="small ghost" data-t20="camp-gm" data-id="' + c.id +
            '">🛡️ Escudo T20</button></div>') + '</div>';
    }).join('') : '<p class="muted">Nenhuma campanha ainda. Crie a sua ou entre com o código do mestre — mapa, chat e feed são os mesmos do CODEX.</p>';
    return '<div class="card"><h2>Campanhas</h2>' +
      '<p class="muted">As campanhas são compartilhadas entre os sistemas: mapa, gaveta, chat e rolagens reaproveitados. Na ficha, escolha a campanha pra rolagem cair no feed dela.</p>' +
      (S.campMsg ? '<p role="status">' + E(S.campMsg) + '</p>' : '') +
      '<div class="grid g2">' + cards + '</div>' +
      '<h3>Criar campanha</h3><div class="grid g2">' +
      '<div><label>Nome</label><input id="t20CampName"></div>' +
      '<div><label>Descrição</label><input id="t20CampDesc"></div>' +
      '<div><label>Senha de mestre (Escudo)</label><input id="t20CampPass" type="password" autocomplete="new-password" placeholder="Pelo menos 4 caracteres"></div>' +
      '<div><label>Confirmar senha</label><input id="t20CampPass2" type="password" autocomplete="new-password"></div></div>' +
      '<p><button type="button" data-t20="camp-create">Criar campanha</button></p>' +
      '<h3>Entrar com código</h3><div class="row">' +
      '<input id="t20JoinCode" placeholder="Código da campanha do mestre" style="flex:1;text-transform:uppercase">' +
      '<button type="button" class="ghost" data-t20="camp-join">Pedir pra entrar</button></div></div>';
  }
  function libraryHtml() {
    var cats = ['', 'Raça', 'Classe', 'Origem', 'Poder', 'Magia', 'Item', 'Monstro', 'Deus', 'Regra'];
    var q = S.libQ.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    var items = LIB.filter(function (e) {
      if (S.libCat && e.cat !== S.libCat) return false;
      if (S.libCat === 'Poder' && S.libPowerCat &&
          powerCat(e.powerCat || (e.raw && e.raw.category)) !== S.libPowerCat) return false;
      if (!q) return true;
      var hay = (e.name + ' ' + e.tag + ' ' + e.summary).toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return hay.includes(q);
    });
    var powerCats = window.CODEX_CHOICES ? CODEX_CHOICES.POWER_CATEGORIES : [];
    var rowHtml = function (e) {
      var add = e.cat === 'Monstro'
        ? ' <button type="button" class="small ghost" data-t20="lib-monster" data-name="' +
          E(e.name) + '">🛡️ Escudo</button>'
        : e.cat !== 'Regra'
        ? ' <button type="button" class="small ghost" data-t20="lib-add" data-name="' +
          E(e.name) + '" data-cat="' + E(e.cat) + '">＋ ficha</button>' : '';
      return '<div class="t20-lib-row"><b>' + E(e.name) + '</b> ' +
        '<span class="muted">' + E(e.cat) + ' · ' + E(e.tag) + '</span>' + add +
        '<br><span class="muted">' + E(e.summary) + '</span>' + libDetail(e) + '</div>';
    };
    var listHtml;
    if (S.libCat === 'Poder') {
      listHtml = powerCats.map(function (cat) {
        var group = items.filter(function (e) {
          return powerCat(e.powerCat || (e.raw && e.raw.category)) === cat.key;
        });
        if (!group.length) return '';
        return '<h3>' + cat.icon + ' ' + E(cat.label) +
          ' <span class="muted">(' + group.length + ')</span></h3>' +
          '<p class="muted">' + E(cat.desc) + '</p>' +
          group.slice(0, 200).map(rowHtml).join('');
      }).join('') || '<p class="muted">Nenhum poder nesta categoria/busca.</p>';
    } else {
      listHtml = items.slice(0, 200).map(rowHtml).join('');
    }
    return '<div class="card"><h2>Biblioteca Tormenta 20</h2>' +
      '<p class="muted">Resumo próprio aqui; texto completo só no livro. ' +
      '<a href="https://jamboeditora.com.br" target="_blank" rel="noopener">Jambô Editora ↗</a> · ' +
      'ferramenta de fã, sem vínculo oficial.</p>' +
      '<div class="libtabs">' + cats.map(function (c) {
        return '<button type="button" class="' + (S.libCat === c ? 'on' : '') +
          '" data-t20="lib-cat" data-cat="' + E(c) + '">' + (c || 'Tudo') + '</button>';
      }).join('') + '</div>' +
      (S.libCat === 'Poder'
        ? '<div class="libtabs" aria-label="Categorias de poder">' +
          '<button type="button" class="' + (!S.libPowerCat ? 'on' : '') +
          '" data-t20="lib-power-cat" data-cat="">Todos os poderes</button>' +
          powerCats.map(function (cat) {
            var n = LIB.filter(function (e) {
              return e.cat === 'Poder' &&
                powerCat(e.powerCat || (e.raw && e.raw.category)) === cat.key;
            }).length;
            return '<button type="button" class="' +
              (S.libPowerCat === cat.key ? 'on' : '') +
              '" data-t20="lib-power-cat" data-cat="' + cat.key + '">' +
              cat.icon + ' ' + E(cat.label) + ' (' + n + ')</button>';
          }).join('') + '</div>'
        : '') +
      '<label>Buscar</label><input id="t20LibQ" type="search" placeholder="guerreiro, bola de fogo, lefou..." value="' + E(S.libQ) + '">' +
      '<p class="muted">' + items.length + ' entrada(s)</p>' +
      listHtml + '</div>';
  }
  function rollerHtml() {
    return '<div class="card"><h2>Rolador livre</h2>' +
      '<div class="row">' + [4, 6, 8, 10, 12, 20, 100].map(function (s) {
        return '<button type="button" class="ghost" data-t20="free-die" data-sides="' + s + '">d' + s + '</button>';
      }).join('') + '</div>' +
      '<label>Expressão (ex.: 2d6+3, 1d20+7)</label><div class="row">' +
      '<input id="t20Expr" style="flex:1" placeholder="1d20+7">' +
      '<button type="button" data-t20="free-roll">Rolar</button></div>' +
      (S.lastRoll ? rollHtml(S.lastRoll) : '') + '</div>';
  }
  function rollHtml(r) {
    return '<div class="t20-roll" role="status"><span class="t20-roll-total">' +
      r.total + '</span><span><b>' + E(r.label || 'Rolagem') + '</b><br>' +
      '<span class="muted">' + E(r.detail || '') + ' = ' + r.total + '</span></span></div>';
  }

  // ---------- ficha ----------
  function meterHtml(key, label, cur, max) {
    return '<div class="t20-meter"><b>' + label + ' ' + cur + '/' + max + '</b>' +
      '<div class="t20-bar"><i style="width:' +
      Math.max(0, Math.min(100, max ? cur / max * 100 : 0)) + '%"></i></div>' +
      '<div class="row">' + [-5, -1, 1, 5].map(function (n) {
        return '<button type="button" class="small ghost" data-t20="meter" data-key="' +
          key + '" data-d="' + n + '">' + fmt(n) + '</button>';
      }).join('') +
      '<button type="button" class="small ghost" data-t20="meter-full" data-key="' +
      key + '">cheio</button></div></div>';
  }
  function editorHtml() {
    var d = S.draft, der = derived(d), c = clsOf(d);
    var camps = campaignsList().filter(function (x) {
      return x.status !== 'pending' && x.status !== 'denied';
    });
    var attrs = ATTRS.map(function (a) {
      return '<div class="t20-attr"><span>' + a[1] + '</span><b>' + fmt(d.attributes[a[0]]) + '</b>' +
        '<div class="row"><button type="button" class="small ghost" data-t20="attr" data-attr="' + a[0] + '" data-d="-1">−</button>' +
        '<button type="button" class="small ghost" data-t20="attr" data-attr="' + a[0] + '" data-d="1">+</button></div></div>';
    }).join('');
    var skills = SKILLS.map(function (s) {
      var trained = d.trained.includes(s[0]);
      return '<div class="t20-skill-row"><button type="button" class="t20-skill" data-t20="roll-skill" data-skill="' + E(s[0]) + '">' +
        '🎲 ' + E(s[0]) + ' <span class="muted">(' + s[1].toUpperCase() + ')</span> <b>' +
        fmt(skillBonus(d, s[0])) + '</b></button>' +
        '<button type="button" class="small ' + (trained ? '' : 'ghost') +
        '" data-t20="train" data-skill="' + E(s[0]) + '" title="Treinada soma +' +
        trainedBonus(d.level) + '">' + (trained ? 'treinada' : 'treinar') + '</button></div>';
    }).join('');
    var attacks = d.attacks.map(function (a, i) {
      return '<div class="t20-row-card"><b>' + E(a.name) + '</b> <span class="muted">' +
        E(a.skill) + ' ' + fmt(skillBonus(d, a.skill) + (a.bonus || 0)) + ' · dano ' +
        E(a.damage) + fmt(a.damageBonus || 0) + ' · crítico ' + E(a.crit) +
        (a.range ? ' · ' + E(a.range) : '') + '</span>' +
        '<div class="row"><button type="button" class="small" data-t20="roll-attack" data-idx="' + i + '">🎲 Atacar</button>' +
        '<button type="button" class="small ghost" data-t20="roll-damage" data-idx="' + i + '">🎲 Dano</button>' +
        '<button type="button" class="small ghost" data-t20="atk-del" data-idx="' + i + '">×</button></div></div>';
    }).join('') || '<p class="muted">Nenhum ataque ainda.</p>';
    var powerCard = function (p, i) {
      var info = powerInfo(p.kind);
      return '<div class="t20-row-card"><b>' + E(p.name) + '</b>' +
        ' <span class="muted">' + info.icon + ' ' + E(info.label) + '</span>' +
        (p.pm ? ' <span class="muted">' + p.pm + ' PM</span>' : '') +
        (p.prereq ? '<br><span class="muted">Pré-requisito: ' + E(p.prereq) + '</span>' : '') +
        (p.description ? '<br><span class="muted">' + E(p.description) + '</span>' : '') +
        '<div class="row">' + (p.pm
          ? '<button type="button" class="small" data-t20="power-use" data-idx="' + i + '">Usar (' + p.pm + ' PM)</button>' : '') +
        '<button type="button" class="small ghost" data-t20="power-del" data-idx="' + i + '">×</button></div></div>';
    };
    var powers = window.CODEX_CHOICES
      ? CODEX_CHOICES.groupPowers(d.powers).map(function (group) {
          return '<h4>' + group.category.icon + ' ' + E(group.category.label) +
            ' <span class="muted">(' + group.powers.length + ')</span></h4>' +
            group.powers.map(function (p) {
              return powerCard(p, d.powers.indexOf(p));
            }).join('');
        }).join('')
      : d.powers.map(powerCard).join('');
    if (!powers) powers = '<p class="muted">Nenhum poder ainda — pegue na Biblioteca com ＋ ficha.</p>';
    var spells = d.spells.map(function (s, i) {
      return '<div class="t20-row-card"><b>' + E(s.name) + '</b> <span class="muted">' +
        s.circle + 'º círculo' + (s.type ? ' · ' + E(s.type) : '') +
        (s.school ? ' · ' + E(s.school) : '') + ' · ' + s.pm + ' PM · CD ' + der.spellDc + '</span>' +
        (s.description ? '<br><span class="muted">' + E(s.description) + '</span>' : '') +
        ((s.enhancements || []).length
          ? '<div class="t20-enhancements"><b>Aprimoramentos</b>' +
            s.enhancements.map(function (x, xi) {
              var on = (s.selectedEnhancements || []).includes(xi);
              return '<label style="display:block"><input type="checkbox" data-t20-enh="' +
                i + ':' + xi + '"' + (on ? ' checked' : '') + '> +' + x.pm +
                ' PM — ' + E(x.text) + '</label>';
            }).join('') + '</div>' : '') +
        '<div class="row"><button type="button" class="small" data-t20="cast" data-idx="' + i + '">✨ Conjurar</button>' +
        '<button type="button" class="small ghost" data-t20="spell-del" data-idx="' + i + '">×</button></div></div>';
    }).join('') || '<p class="muted">Nenhuma magia ainda — pegue na Biblioteca com ＋ ficha.</p>';
    var items = d.items.map(function (it, i) {
      return '<div class="t20-row-card"><b>' + E(it.name) + '</b> <span class="muted">×' + it.qty +
        (it.weight ? ' · ' + E(it.weight) : '') + (it.notes ? ' · ' + E(it.notes) : '') + '</span>' +
        '<div class="row"><button type="button" class="small ghost" data-t20="item-qty" data-idx="' + i + '" data-d="-1">−</button>' +
        '<button type="button" class="small ghost" data-t20="item-qty" data-idx="' + i + '" data-d="1">+</button>' +
        '<button type="button" class="small ghost" data-t20="item-del" data-idx="' + i + '">×</button></div></div>';
    }).join('') || '<p class="muted">Mochila vazia.</p>';

    return '<div class="card"><div class="row" style="justify-content:space-between">' +
      '<button type="button" class="ghost" data-t20="back">← Personagens</button>' +
      '<span class="muted" id="t20SaveState">' + E(S.saveState) + '</span>' +
      '<div class="row"><button type="button" class="small ghost" data-t20="rest" title="Noite de sono: recupera 1 PV e 1 PM por nível">🌙 Descanso</button>' +
      '<button type="button" class="small ghost" data-t20="choices">🧭 Escolhas da raça/classe' +
      (t20PendingChoices(d).length ? ' (' + t20PendingChoices(d).length + ' pendente' +
        (t20PendingChoices(d).length > 1 ? 's' : '') + ')' : '') + '</button>' +
      '<button type="button" class="small ghost" data-t20="levelup">⬆ Subir de nível</button>' +
      '<button type="button" class="small" data-t20="save">Salvar ficha</button></div></div>' +
      (S.lastRoll ? rollHtml(S.lastRoll) : '') +
      '<div class="grid g3">' +
      '<div><label>Nome</label><input data-t20f="name" value="' + E(d.name) + '"></div>' +
      '<div><label>Raça</label><select data-t20f="race">' + RACES.map(function (r) {
        return '<option' + (r[0] === d.race ? ' selected' : '') + '>' + E(r[0]) + '</option>';
      }).join('') + (RACES.some(function (r) { return r[0] === d.race; }) ? ''
        : '<option selected>' + E(d.race) + '</option>') + '</select></div>' +
      '<div><label>Classe</label><select data-t20f="className">' +
      Object.keys(CLASSES).map(function (n) {
        return '<option' + (n === d.className ? ' selected' : '') + '>' + E(n) + '</option>';
      }).join('') + '</select></div>' +
      '<div><label>Origem</label><input data-t20f="origin" list="t20Origins" value="' + E(d.origin) + '">' +
      '<datalist id="t20Origins">' + ORIGINS.map(function (o) {
        return '<option value="' + E(o) + '">';
      }).join('') + '</datalist></div>' +
      '<div><label>Divindade</label><input data-t20f="deity" value="' + E(d.deity) + '"></div>' +
      '<div><label>Nível</label><input type="number" min="1" max="20" data-t20f="level" value="' + d.level + '"></div>' +
      '<div><label>Campanha (rolagens no feed dela)</label><select data-t20f="campaignId">' +
      '<option value="">— nenhuma —</option>' + camps.map(function (cp) {
        return '<option value="' + cp.id + '"' +
          (d.campaignId === cp.id ? ' selected' : '') + '>' + E(cp.name) + '</option>';
      }).join('') + '</select></div>' +
      '<div><label>Tamanho</label><input data-t20f="size" value="' + E(d.size) + '"></div>' +
      '<div><label>Deslocamento</label><input data-t20f="speed" value="' + E(d.speed) + '"></div>' +
      '</div>' +
      '<p class="muted">' + E(c.summary) + ' PV ' + c.hp + ' + Constituição (depois +' +
      c.hpLevel + ' + Con/nível) · PM ' + c.pm + '/nível' +
      (der.keyAttr ? ' + ' + der.keyAttr.toUpperCase() : '') + '.</p>' +
      '<div class="grid g3">' + meterHtml('hpCur', '❤️ PV', d.hpCur, der.hpMax) +
      meterHtml('pmCur', '🔮 PM', d.pmCur, der.pmMax) +
      '<div class="t20-meter"><b>🛡️ Defesa ' + der.defense + '</b>' +
      '<p class="muted" style="margin:4px 0">10 + ' +
      (d.armorHeavy ? 'Des 0 (armadura pesada não soma Destreza; deslocamento −3m)'
        : 'Des ' + fmt(d.attributes.des)) +
      ' + armadura ' + (d.armorBonus || 0) + ' + escudo ' + (d.shieldBonus || 0) +
      ' + outros ' + (d.defenseOther || 0) + '<br>CD de magia ' + der.spellDc +
      ' · Iniciativa ' + fmt(skillBonus(d, 'Iniciativa')) +
      ' · Percepção ' + fmt(skillBonus(d, 'Percepção')) + '</p>' +
      '<div class="grid g3">' +
      '<div><label>Armadura</label><input type="number" data-t20f="armorBonus" value="' + (d.armorBonus || 0) + '"></div>' +
      '<div><label>Escudo</label><input type="number" data-t20f="shieldBonus" value="' + (d.shieldBonus || 0) + '"></div>' +
      '<div><label>Outros</label><input type="number" data-t20f="defenseOther" value="' + (d.defenseOther || 0) + '"></div>' +
      '</div><label style="display:block;margin-top:6px"><input type="checkbox" data-t20f="armorHeavy"' +
      (d.armorHeavy ? ' checked' : '') +
      '> Armadura pesada (não soma Destreza na Defesa)</label></div></div>' +
      '<h3>Atributos</h3><div class="t20-attrs">' + attrs + '</div>' +
      '<h3>Perícias <span class="muted">(toque pra rolar · metade do nível +' +
      Math.floor(d.level / 2) + ')</span></h3><div class="t20-skills">' + skills + '</div>' +
      '<h3>Ataques</h3>' + attacks +
      '<div class="grid g3"><div><label>Novo ataque</label><input id="t20AtkName" placeholder="Espada longa"></div>' +
      '<div><label>Perícia</label><select id="t20AtkSkill"><option>Luta</option><option>Pontaria</option></select></div>' +
      '<div><label>Dano</label><input id="t20AtkDamage" placeholder="1d8"></div>' +
      '<div><label>Bônus dano</label><input id="t20AtkDmgBonus" type="number" value="0"></div>' +
      '<div><label>Crítico</label><input id="t20AtkCrit" value="20/x2"></div>' +
      '<div><label>Alcance</label><input id="t20AtkRange" placeholder="corpo a corpo"></div></div>' +
      '<p><button type="button" class="small ghost" data-t20="atk-add">＋ Adicionar ataque</button></p>' +
      '<h3>Poderes por categoria</h3>' + powers +
      '<div class="grid g3"><div><label>Novo poder</label><input id="t20PowName"></div>' +
      '<div><label>Categoria</label><select id="t20PowCat">' +
      (window.CODEX_CHOICES ? CODEX_CHOICES.POWER_CATEGORIES : [])
        .map(function (cat) {
          return '<option value="' + cat.key + '">' + cat.icon + ' ' +
            E(cat.label) + '</option>';
        }).join('') + '</select></div>' +
      '<div><label>Custo PM</label><input id="t20PowPm" type="number" min="0" value="0"></div>' +
      '<div><label>Descrição</label><input id="t20PowDesc"></div></div>' +
      '<p><button type="button" class="small ghost" data-t20="power-add">＋ Adicionar poder</button></p>' +
      '<h3>Magias</h3>' + spells +
      '<div class="grid g3"><div><label>Nova magia</label><input id="t20SpellName"></div>' +
      '<div><label>Círculo</label><input id="t20SpellCircle" type="number" min="1" max="5" value="1"></div>' +
      '<div><label>Custo PM</label><input id="t20SpellPm" type="number" min="0" value="1"></div>' +
      '<div><label>Tipo/escola</label><input id="t20SpellType" placeholder="arcana"></div>' +
      '<div><label>Descrição</label><input id="t20SpellDesc"></div></div>' +
      '<p><button type="button" class="small ghost" data-t20="spell-add">＋ Adicionar magia</button></p>' +
      '<h3>Itens · <span class="muted">T$ </span><input type="number" data-t20f="tibares" value="' +
      d.tibares + '" style="width:110px;display:inline-block" aria-label="Tibares"></h3>' + items +
      '<div class="row"><input id="t20ItemName" placeholder="Novo item" style="flex:1">' +
      '<button type="button" class="small ghost" data-t20="item-add">＋ Item</button></div>' +

      '<h3>Traços, poderes de classe e origem</h3>' +
      ((d.raceTraits || []).length ? '<p><b>Raça:</b> ' +
        d.raceTraits.map(function (x) {
          return E(x.name) + (x.description ? ' — ' + E(x.description) : '');
        }).join('<br>') + '</p>' : '') +
      ((d.classFeatures || []).length ? '<p><b>Classe:</b> ' +
        d.classFeatures.map(function (x) {
          return 'Nv ' + x.level + ' ' + E(x.name) +
            (x.description ? ' — ' + E(x.description) : '');
        }).join('<br>') + '</p>' : '') +
      ((d.originBenefits || []).length ? '<p><b>Origem:</b> ' +
        E(d.originBenefits.join(', ')) + '</p>' : '') +
      '<div class="row"><button type="button" class="small ghost" data-t20="sync-class">↻ Sincronizar poderes da classe até o nível</button></div>' +
      '<h3>Condições e defesas especiais</h3>' +
      '<p class="muted">PV temporário ' + (d.tempHp || 0) +
      ' · limite de PM por uso ' + der.pmLimit +
      ' · carga ' + der.load.toFixed(1) + '/' + der.loadCapacity + ' espaços' +
      (der.overloaded
        ? ' <b>(sobrecarregado: penalidade de armadura −5 e deslocamento −3m)</b>'
        : '') + '</p>' +
      '<div class="grid g3">' +
      '<div><label>PV temporário</label><input type="number" min="0" data-t20f="tempHp" value="' + (d.tempHp || 0) + '"></div>' +
      '<div><label>Condições (separadas por vírgula)</label><input data-t20f="conditionsText" value="' + E((d.conditions || []).join(', ')) + '"></div>' +
      '<div><label>Resistências</label><input data-t20f="resistancesText" value="' + E((d.resistances || []).join(', ')) + '"></div>' +
      '<div><label>Vulnerabilidades</label><input data-t20f="vulnerabilitiesText" value="' + E((d.vulnerabilities || []).join(', ')) + '"></div>' +
      '<div><label>Imunidades</label><input data-t20f="immunitiesText" value="' + E((d.immunities || []).join(', ')) + '"></div>' +
      '<div><label>Descrição</label><input data-t20f="description" value="' + E(d.description || '') + '"></div></div>' +
      '<h3>📝 Notas</h3><textarea data-t20f="notes" rows="4" placeholder="História, aliados, dívidas, juramentos...">' +
      E(d.notes) + '</textarea>' +
      '<details class="hint"><summary>ⓘ Ajustes finos (máximos manuais)</summary>' +
      '<div class="grid g3"><div><label>PV máximo manual (vazio = fórmula ' + der.hpFormula +
      ')</label><input type="number" data-t20f="hpMaxManual" value="' +
      (d.hpMaxManual == null ? '' : d.hpMaxManual) + '"></div>' +
      '<div><label>PM máximo manual (vazio = fórmula ' + der.pmFormula +
      ')</label><input type="number" data-t20f="pmMaxManual" value="' +
      (d.pmMaxManual == null ? '' : d.pmMaxManual) + '"></div>' +
      '<div><label>Bônus de PM (poderes/raça)</label><input type="number" data-t20f="pmBonus" value="' +
      (d.pmBonus || 0) + '"></div></div></details>' +
      (S.draftId ? '<p><button type="button" class="small ghost" data-t20="del" data-id="' +
        S.draftId + '">Apagar personagem</button></p>' : '') +
      '</div>';
  }
  function setSaveState(t) {
    S.saveState = t;
    var n = el('t20SaveState');
    if (n) n.textContent = t;
  }
  function saveNow() {
    if (!S.draft) return Promise.resolve(null);
    if (!String(S.draft.name || '').trim()) {
      setSaveState('⚠️ dê um nome pro herói pra salvar');
      return Promise.reject(new Error(
        'Dê um nome pro herói antes de salvar a ficha.'));
    }
    setSaveState('salvando...');
    var body = { data: S.draft };
    if (S.draftId) body.id = S.draftId;
    return apiCall('/api/tormenta', body).then(function (r) {
      if (r.sheet && r.sheet.id) S.draftId = r.sheet.id;
      setSaveState('salvo ✓');
      return r.sheet;
    });
  }
  function queueSave() {
    setSaveState('alterações pendentes...');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      saveNow().catch(function (e) { setSaveState('erro ao salvar: ' + e.message); });
    }, 700);
  }
  function roll(body, label) {
    clearTimeout(saveTimer);
    return saveNow().then(function () {
      if (!S.draftId) throw new Error('Salve a ficha antes de rolar.');
      body.sheetId = S.draftId;
      if (S.draft.campaignId) body.campaignId = S.draft.campaignId;
      return apiCall('/api/tormenta/roll', body);
    }).then(function (r) {
      if (r.sheet) {
        var fresh = normalize(r.sheet.data);
        S.draft.hpCur = fresh.hpCur; S.draft.pmCur = fresh.pmCur;
      }
      S.lastRoll = { total: r.total, detail: r.detail, label: label };
      render();
      if (window.RollHistory) RollHistory.refresh();
      return r;
    }).catch(function (e) { alert(e.message); });
  }

  // ---------- criação guiada ----------
  var ATTR_COST = { '-1': -1, '0': 0, '1': 1, '2': 2, '3': 4, '4': 7 };
  function wizardStart() {
    S.wizard = { step: 0, draft: blankDraft(), q: '', src: '' };
    S.wizErr = ''; S.creating = false;
    S.wizard.draft.attributes = { for: 0, des: 0, con: 0, int: 0, sab: 0, car: 0 };
    S.wizard.draft.trained = clsOf(S.wizard.draft).fixed.slice();
    S.wizard.draft.attacks = [];
    render();
  }
  function wizardPoints(d) {
    return 10 - ATTRS.reduce(function (n, a) {
      return n + (ATTR_COST[String(d.attributes[a[0]])] || 0);
    }, 0);
  }
  function wizardHtml() {
    var w = S.wizard, d = w.draft, c = clsOf(d), der = derived(d);
    var steps = ['Raça, classe e origem', 'Atributos', 'Perícias',
      'Poderes e magias', 'Nome e revisão'];
    var head = '<div class="card"><div class="row" style="justify-content:space-between">' +
      '<button type="button" class="ghost" data-t20="wiz-cancel">← Cancelar</button>' +
      '<b>🧭 Criação guiada Tormenta 20</b><span class="muted">passo ' +
      (w.step + 1) + '/5</span></div><p class="muted">' +
      steps.map(function (s, i) {
        return (i === w.step ? '<b>' + E(s) + '</b>' : E(s));
      }).join(' · ') + '</p>';
    var body = '';
    if (w.step === 0) {
      var fold = function (x) {
        return String(x || '').toLowerCase().normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
      };
      var q = fold(w.q), src = w.src || '';
      var match = function (e) {
        return (!src || (e.raw && e.raw.source) === src) &&
          (!q || fold(e.name + ' ' + e.tag + ' ' + e.summary).includes(q));
      };
      var opts = function (cat, current) {
        var list = LIB.filter(function (e) { return e.cat === cat && match(e); });
        var groups = {};
        list.forEach(function (e) {
          var g = (e.raw && e.raw.source) || 'Outros';
          (groups[g] = groups[g] || []).push(e);
        });
        var html = Object.keys(groups).map(function (g) {
          return '<optgroup label="' + E(g) + ' (' + groups[g].length + ')">' +
            groups[g].map(function (e) {
              return '<option' + (e.name === current ? ' selected' : '') +
                '>' + E(e.name) + '</option>';
            }).join('') + '</optgroup>';
        }).join('');
        return { html: html, n: list.length,
          total: LIB.filter(function (e) { return e.cat === cat; }).length };
      };
      var raceOpts = opts('Raça', d.race), classOpts = opts('Classe', d.className),
        originOpts = opts('Origem', d.origin);
      var raceEntry = LIB.find(function (e) {
        return e.cat === 'Raça' && e.name === d.race; });
      var originEntry = LIB.find(function (e) {
        return e.cat === 'Origem' && e.name === d.origin; });
      var sources = ['', 'Livro Básico', 'Ameaças de Arton',
        'Heróis de Arton', 'Deuses de Arton'];
      body = '<div class="grid g2"><div><label>Buscar raça, classe ou origem</label>' +
        '<input id="t20WizQ" type="search" placeholder="lefou, frade, boticário..." value="' +
        E(w.q || '') + '"></div><div><label>Livro</label><select id="t20WizSrc">' +
        sources.map(function (x) {
          return '<option value="' + E(x) + '"' + (x === src ? ' selected' : '') +
            '>' + E(x || 'Todos os livros') + '</option>';
        }).join('') + '</select></div></div>' +
        '<p class="muted">Catálogo completo dos livros: ' + raceOpts.total +
        ' raças · ' + classOpts.total + ' classes · ' + originOpts.total +
        ' origens' + (q || src ? ' — mostrando ' + raceOpts.n + '/' +
          classOpts.n + '/' + originOpts.n + ' com o filtro' : '') + '.</p>' +
        '<div class="grid g2"><div><label>Raça (' + raceOpts.n + ')</label>' +
        '<select data-t20w="race">' + raceOpts.html + '</select><p class="muted">' +
        E(raceEntry ? raceEntry.summary : '') +
        (raceEntry && raceEntry.raw
          ? '<br>' + E(raceEntry.raw.attributes || '') + ' · ' +
            E(raceEntry.raw.size || '') + ' · ' + E(raceEntry.raw.speed || '') +
            '<br>Habilidades: ' +
            E((raceEntry.raw.abilities || []).join(', ')) : '') +
        '</p></div>' +
        '<div><label>Classe (' + classOpts.n + ')</label>' +
        '<select data-t20w="className">' + classOpts.html +
        '</select><p class="muted">' + E(c.summary) + '<br>PV ' + c.hp +
        ' + Con · PM ' + c.pm + '/nível · perícias fixas: ' + c.fixed.join(', ') +
        ' + ' + c.choose + ' da lista.</p></div>' +
        '<div><label>Origem (' + originOpts.n + ')</label>' +
        '<select data-t20w="origin"><option value="">— escolher —</option>' +
        originOpts.html + '</select><p class="muted">' +
        E(originEntry ? originEntry.summary +
          ' Benefícios: ' + ((originEntry.raw.benefits || []).join('; ')) +
          '. Itens: ' + (originEntry.raw.items || '') :
          'Escolha dois benefícios (perícias/poderes) e os itens da origem.') +
        '</p></div>' +
        '<div><label>Nível inicial</label><input type="number" min="1" max="20" data-t20w="level" value="' + d.level + '"></div></div>' +
        '<div class="row"><button type="button" data-t20="wiz-choices">🧭 Escolhas da raça, classe e origem' +
        (t20PendingChoices(d).length ? ' (' + t20PendingChoices(d).length + ' pendente' +
          (t20PendingChoices(d).length > 1 ? 's' : '') + ')' : ' ✓') +
        '</button><span class="muted">Trocar raça, classe ou origem abre o pop-up automaticamente.</span></div>';
    } else if (w.step === 1) {
      body = '<p>Compra de pontos: <b>' + wizardPoints(d) + ' ponto(s) restantes</b> ' +
        '<span class="muted">(1 custa 1 · 2 custa 2 · 3 custa 4 · 4 custa 7 · −1 devolve 1). ' +
        'O ajuste racial fixo e os atributos escolhidos no pop-up entram ao criar.</span></p><div class="t20-attrs">' +
        ATTRS.map(function (a) {
          return '<div class="t20-attr"><span>' + a[1] + '</span><b>' +
            fmt(d.attributes[a[0]]) + '</b><div class="row">' +
            '<button type="button" class="small ghost" data-t20="wiz-attr" data-attr="' + a[0] + '" data-d="-1">−</button>' +
            '<button type="button" class="small ghost" data-t20="wiz-attr" data-attr="' + a[0] + '" data-d="1">+</button></div></div>';
        }).join('') + '</div><p class="muted">Prévia: PV ' + der.hpMax + ' · PM ' +
        der.pmMax + ' · Defesa ' + der.defense + '</p>';
    } else if (w.step === 2) {
      var extraInt = Math.max(0, d.attributes.int || 0);
      body = '<p>Fixas da classe já marcadas.' +
        (c.fixedChoice
          ? ' Marque também <b>1 fixa à escolha</b> entre <b>' +
            c.fixedChoice.join(' ou ') + '</b>.'
          : '') +
        ' Escolha <b>' + c.choose +
        '</b> da lista da classe' + (extraInt
          ? ' + <b>' + extraInt + '</b> extra(s) de Inteligência (qualquer uma)' : '') +
        '. Marcadas: <b>' + d.trained.length + '</b>.</p><div class="t20-skills">' +
        SKILLS.map(function (s) {
          var fixed = c.fixed.includes(s[0]);
          var fixedChoice = !fixed && c.fixedChoice &&
            c.fixedChoice.includes(s[0]);
          var inList = fixed || fixedChoice || c.list.includes(s[0]);
          var on = d.trained.includes(s[0]);
          return '<button type="button" class="t20-skill' + (on ? ' on' : '') +
            '" data-t20="wiz-skill" data-skill="' + E(s[0]) + '"' +
            (fixed ? ' disabled title="Fixa da classe"' : '') + '>' +
            (on ? '✓ ' : '') + E(s[0]) + ' <span class="muted">(' + s[1].toUpperCase() +
            (fixed ? ' · fixa' : fixedChoice ? ' · fixa à escolha'
              : inList ? ' · da classe' : '') + ')</span> <b>' +
            fmt(skillBonus(d, s[0])) + '</b></button>';
        }).join('') + '</div>';
    } else if (w.step === 3) {
      var pickRow = function (e) {
        var on = e.cat === 'Poder'
          ? d.powers.some(function (p) { return p.name === e.name; })
          : d.spells.some(function (s) { return s.name === e.name; });
        return '<div class="t20-row-card"><button type="button" class="small ' +
          (on ? '' : 'ghost') + '" data-t20="wiz-pick" data-cat="' + E(e.cat) +
          '" data-name="' + E(e.name) + '">' + (on ? '✓ ' : '＋ ') + E(e.name) +
          '</button> <span class="muted">' + E(e.tag) + ' — ' + E(e.summary) + '</span></div>';
      };
      var powerCats = window.CODEX_CHOICES ? CODEX_CHOICES.POWER_CATEGORIES : [];
      body = '<p>Marque poderes e magias iniciais (dá pra ajustar depois na ficha). ' +
        'Poderes separados por categoria; magia de 1º círculo custa 1 PM.</p>' +
        '<div class="libtabs" aria-label="Categorias de poder">' +
        '<button type="button" class="' + (!S.wizPowerCat ? 'on' : '') +
        '" data-t20="wiz-power-cat" data-cat="">Todos</button>' +
        powerCats.map(function (cat) {
          return '<button type="button" class="' +
            (S.wizPowerCat === cat.key ? 'on' : '') +
            '" data-t20="wiz-power-cat" data-cat="' + cat.key + '">' +
            cat.icon + ' ' + E(cat.label) + '</button>';
        }).join('') + '</div>' +
        powerCats.map(function (cat) {
          if (S.wizPowerCat && S.wizPowerCat !== cat.key) return '';
          var group = LIB.filter(function (e) {
            return e.cat === 'Poder' &&
              powerCat(e.powerCat || (e.raw && e.raw.category)) === cat.key;
          });
          if (!group.length) return '';
          return '<h3>' + cat.icon + ' ' + E(cat.label) +
            ' <span class="muted">(' + group.length + ')</span></h3>' +
            group.map(pickRow).join('');
        }).join('') +
        '<h3>✨ Magias</h3>' + LIB.filter(function (e) {
          return e.cat === 'Magia';
        }).map(pickRow).join('');
    } else {
      body = '<div class="grid g2"><div><label>Nome do herói</label>' +
        '<input data-t20w="name" value="' + E(d.name) + '" placeholder="Nome"></div>' +
        '<div><label>Divindade (opcional)</label><input data-t20w="deity" value="' + E(d.deity) + '"></div></div>' +
        '<div class="t20-row-card"><b>' + E(d.name || 'Sem nome') + '</b> — ' +
        E(d.race) + ' · ' + E(d.className) + ' nível ' + d.level +
        (d.origin ? ' · ' + E(d.origin) : '') + '<br><span class="muted">PV ' +
        der.hpMax + ' · PM ' + der.pmMax + ' · Defesa ' + der.defense +
        ' · CD de magia ' + der.spellDc + '<br>Atributos: ' +
        ATTRS.map(function (a) { return a[0].toUpperCase() + ' ' + fmt(d.attributes[a[0]]); }).join(' · ') +
        '<br>Perícias treinadas: ' + (d.trained.join(', ') || 'nenhuma') +
        '<br>Poderes: ' + (window.CODEX_CHOICES
          ? CODEX_CHOICES.groupPowers(d.powers).map(function (g) {
              return g.category.icon + ' ' + g.category.short + ': ' +
                g.powers.map(function (p) { return p.name; }).join(', ');
            }).join(' · ') || 'nenhum'
          : d.powers.map(function (p) { return p.name; }).join(', ') || 'nenhum') +
        '<br>Magias: ' + (d.spells.map(function (s) { return s.name; }).join(', ') || 'nenhuma') +
        (t20PendingChoices(d).length
          ? '<br><b>Escolhas pendentes:</b> ' +
            E(t20PendingChoices(d).map(function (x) { return x.title; }).join(' · '))
          : '<br><b>Escolhas da raça/classe/origem: tudo decidido ✓</b>') +
        '</span></div>' +
        '<p><button type="button" class="small ghost" data-t20="wiz-choices">🧭 Revisar escolhas</button></p>';
    }
    var foot = '<div class="row" style="justify-content:space-between;margin-top:14px">' +
      (w.step > 0 ? '<button type="button" class="ghost" data-t20="wiz-back">← Voltar</button>' : '<span></span>') +
      (w.step < 4
        ? '<button type="button" data-t20="wiz-next">Continuar →</button>'
        : '<button type="button" data-t20="wiz-finish"' +
        (S.creating ? ' disabled' : '') + '>' +
        (S.creating ? 'Criando...' : 'Criar personagem') + '</button>') +
      '</div>';
    var errHtml = S.wizErr
      ? '<p class="err" role="alert">⚠️ Não deu pra criar: ' + E(S.wizErr) +
        ' Confira e tente de novo — nada foi perdido.</p>' : '';
    return head + errHtml + body + foot + '</div>';
  }

  // ---------- eventos ----------
  function run(p) { Promise.resolve(p).catch(function (e) { alert(e.message); }); }
  function onClick(e) {
    var b = e.target.closest ? e.target.closest('[data-t20]') : null;
    if (!b || b.disabled) return;
    var act = b.getAttribute('data-t20');
    var idx = Number(b.getAttribute('data-idx'));
    var d = S.draft;
    switch (act) {
      case 'view': S.view = b.getAttribute('data-view'); render(); break;
      case 'reload': S.loaded = false; render(); load().then(render); break;
      case 'guided': wizardStart(); break;
      case 'new':
        S.draft = blankDraft(); S.draftId = null; S.lastRoll = null;
        S.saveState = 'ficha nova — salve pra guardar'; render(); break;
      case 'open': {
        var sh = S.sheets.find(function (x) { return x.id === Number(b.getAttribute('data-id')); });
        if (sh) {
          S.draft = normalize(sh.data); S.draftId = sh.id;
          S.lastRoll = null; S.saveState = ''; render();
        }
        break;
      }
      case 'back':
        run(saveNow().then(load).then(function () {
          S.draft = null; S.draftId = null; render();
        }));
        break;
      case 'del': {
        var id = Number(b.getAttribute('data-id'));
        var target = S.sheets.find(function (x) { return x.id === id; });
        var nm = target ? normalize(target.data).name : (d && d.name) || '';
        if (!confirm('Apagar o personagem "' + nm + '" de Tormenta 20?')) break;
        run(apiCall('/api/tormenta/delete', { id: id }).then(load).then(function () {
          if (S.draftId === id) { S.draft = null; S.draftId = null; }
          render();
        }));
        break;
      }
      case 'save': run(saveNow().then(load).then(render)); break;
      case 'attr':
        d.attributes[b.getAttribute('data-attr')] = Math.max(-5, Math.min(15,
          (d.attributes[b.getAttribute('data-attr')] || 0) +
          Number(b.getAttribute('data-d'))));
        render(); queueSave(); break;
      case 'meter': {
        var key = b.getAttribute('data-key');
        var der = derived(d);
        var max = key === 'hpCur' ? der.hpMax : der.pmMax;
        d[key] = Math.max(key === 'hpCur' ? -99 : 0,
          Math.min(max, d[key] + Number(b.getAttribute('data-d'))));
        render(); queueSave(); break;
      }
      case 'meter-full': {
        var k2 = b.getAttribute('data-key'), der2 = derived(d);
        d[k2] = k2 === 'hpCur' ? der2.hpMax : der2.pmMax;
        render(); queueSave(); break;
      }
      case 'rest':
        d.hpCur = Math.min(derived(d).hpMax, d.hpCur + d.level);
        d.pmCur = Math.min(derived(d).pmMax, d.pmCur + d.level);
        render(); queueSave();
        S.lastRoll = { total: d.level, label: 'Descanso',
          detail: 'recuperou ' + d.level + ' PV e ' + d.level + ' PM' };
        render(); break;
      case 'choices':
        openT20Choices(d, { includeSpells: true, focus: 'sheet' });
        break;
      case 'levelup': {
        if (d.level >= 20) { alert('Nível máximo (20).'); break; }
        var nextLevel = d.level + 1;
        var doLevelUp = function () {
          var before = derived(d);
          d.level = nextLevel;
          var after = derived(d);
          d.hpCur += Math.max(0, after.hpMax - before.hpMax);
          d.pmCur += Math.max(0, after.pmMax - before.pmMax);
          render(); queueSave();
          alert('Nível ' + d.level + '! PV máximo ' + after.hpMax +
            ', PM máximo ' + after.pmMax + '.');
        };
        var opened = window.CODEX_CHOICES && openT20Choices(d, {
          focus: 'levelup-' + nextLevel,
          title: 'Subir para o ' + nextLevel + 'º nível — escolhas',
          subtitle: 'Poder de classe do nível (por categoria) e magia nova, se houver. Aplicar sobe o nível e grava na ficha.',
          defs: CODEX_CHOICES.t20LevelChoices(d.className, nextLevel, {
            schools: (d.progressionChoices || {}).classSchools || [],
            excludePowers: d.powers.map(function (p) { return p.name; }),
            excludeSpells: d.spells.map(function (s) { return s.name; })
          }),
          secondaryLabel: 'Subir e decidir depois',
          onSecondary: doLevelUp,
          onApply: doLevelUp
        });
        if (!opened) doLevelUp();
        break;
      }
      case 'train': {
        var sk = b.getAttribute('data-skill');
        var i = d.trained.indexOf(sk);
        if (i >= 0) d.trained.splice(i, 1); else d.trained.push(sk);
        render(); queueSave(); break;
      }
      case 'roll-skill':
        run(roll({ kind: 'skill', skill: b.getAttribute('data-skill') },
          b.getAttribute('data-skill')));
        break;
      case 'roll-attack': {
        var a = d.attacks[idx];
        if (a) run(roll({ kind: 'attack', skill: a.skill,
          extraBonus: a.bonus || 0, label: 'Ataque: ' + a.name },
          'Ataque: ' + a.name));
        break;
      }
      case 'roll-damage': {
        var a2 = d.attacks[idx];
        if (a2) {
          var expr = a2.damage + ((a2.damageBonus || 0)
            ? ((a2.damageBonus > 0 ? '+' : '') + a2.damageBonus) : '');
          run(roll({ kind: 'damage', expr: expr, label: 'Dano: ' + a2.name },
            'Dano: ' + a2.name));
        }
        break;
      }
      case 'cast': {
        var s = d.spells[idx];
        if (!s) break;
        var enh = (s.selectedEnhancements || []).map(function (xi) {
          return (s.enhancements || [])[xi];
        }).filter(Boolean);
        var totalPm = s.pm + enh.reduce(function (n, x) { return n + x.pm; }, 0);
        if (!confirm('Conjurar ' + s.name + ' gastando ' + totalPm + ' PM' +
            (enh.length ? ' (com ' + enh.length + ' aprimoramento(s))' : '') +
            '?' + (d.campaignId ? ' Vai pro chat da campanha.' : ''))) break;
        run(roll({ kind: 'spell', label: s.name, pmCost: totalPm,
          enhancements: enh.map(function (x) {
            return '+' + x.pm + ' PM: ' + x.text;
          }).join('; '),
          circle: s.circle, school: s.school || s.type || '',
          summary: s.description || '',
          requestId: 't20-' + Date.now() + '-' + Math.random().toString(36).slice(2) },
          'Magia: ' + s.name));
        break;
      }
      case 'power-use': {
        var p = d.powers[idx];
        if (!p) break;
        run(roll({ kind: 'power', label: p.name, pmCost: p.pm,
          summary: p.description || '',
          requestId: 't20-' + Date.now() + '-' + Math.random().toString(36).slice(2) },
          'Poder: ' + p.name));
        break;
      }
      case 'atk-add': {
        var nm2 = el('t20AtkName').value.trim();
        if (!nm2) { alert('Dê um nome pro ataque.'); break; }
        d.attacks.push({ name: nm2, skill: el('t20AtkSkill').value, bonus: 0,
          damage: el('t20AtkDamage').value.trim() || '1d6',
          damageBonus: Number(el('t20AtkDmgBonus').value) || 0,
          crit: el('t20AtkCrit').value.trim() || '20/x2',
          range: el('t20AtkRange').value.trim(), notes: '' });
        render(); queueSave(); break;
      }
      case 'atk-del': d.attacks.splice(idx, 1); render(); queueSave(); break;
      case 'power-add': {
        var pn = el('t20PowName').value.trim();
        if (!pn) { alert('Dê um nome pro poder.'); break; }
        d.powers.push({ name: pn, kind: powerCat(el('t20PowCat') && el('t20PowCat').value),
          pm: Math.max(0, Number(el('t20PowPm').value) || 0),
          description: el('t20PowDesc').value.trim() });
        render(); queueSave(); break;
      }
      case 'power-del': d.powers.splice(idx, 1); render(); queueSave(); break;
      case 'spell-add': {
        var sn = el('t20SpellName').value.trim();
        if (!sn) { alert('Dê um nome pra magia.'); break; }
        d.spells.push({ name: sn,
          circle: Math.max(1, Math.min(5, Number(el('t20SpellCircle').value) || 1)),
          pm: Math.max(0, Number(el('t20SpellPm').value) || 0),
          type: el('t20SpellType').value.trim(), school: '',
          description: el('t20SpellDesc').value.trim() });
        render(); queueSave(); break;
      }
      case 'spell-del': d.spells.splice(idx, 1); render(); queueSave(); break;
      case 'item-add': {
        var iname = el('t20ItemName').value.trim();
        if (!iname) break;
        d.items.push({ name: iname, qty: 1, weight: '', notes: '' });
        render(); queueSave(); break;
      }
      case 'item-qty':
        if (d.items[idx]) {
          d.items[idx].qty = Math.max(0,
            d.items[idx].qty + Number(b.getAttribute('data-d')));
        }
        render(); queueSave(); break;
      case 'item-del': d.items.splice(idx, 1); render(); queueSave(); break;
      case 'lib-cat': S.libCat = b.getAttribute('data-cat'); render(); break;
      case 'lib-power-cat':
        S.libPowerCat = b.getAttribute('data-cat'); render(); break;
      case 'wiz-power-cat':
        S.wizPowerCat = b.getAttribute('data-cat'); render(); break;
      case 'wiz-choices':
        if (S.wizard) openT20Choices(S.wizard.draft,
          { guided: true, includeSpells: true, focus: 'wizard' });
        break;
      case 'camp-gm':
        S.gmCampaignId = Number(b.getAttribute('data-id'));
        S.view = 'gm'; render(); break;
      case 'sync-class': {
        var centry = LIB.find(function (x) {
          return x.cat === 'Classe' && x.name === d.className;
        });
        if (centry) applyLibToDraft(d, centry);
        render(); queueSave(); break;
      }
      case 'lib-monster': {
        var mon = LIB.find(function (x) {
          return x.cat === 'Monstro' && x.name === b.getAttribute('data-name');
        });
        if (!mon) break;
        try { sessionStorage.setItem('t20PendingMonster', JSON.stringify(mon.raw || mon)); } catch (err) {}
        if (window.T20GM && T20GM.addMonster) {
          run(Promise.resolve(T20GM.addMonster(mon.raw || mon, S.gmCampaignId, t20Helpers()))
            .then(function () { S.view = 'gm'; render(); }));
        } else {
          S.view = 'gm'; render();
          alert('Ameaça separada pro Escudo: abra a campanha e adicione "' + mon.name + '".');
        }
        break;
      }
      case 'lib-add': {
        var entry = LIB.find(function (x) {
          return x.name === b.getAttribute('data-name') &&
            x.cat === b.getAttribute('data-cat');
        });
        if (!entry) break;
        if (!S.draft) {
          alert('Abra uma ficha de Tormenta 20 primeiro (Personagens), depois volte aqui e toque em ＋ ficha.');
          S.view = 'chars'; render(); break;
        }
        if (entry.cat === 'Raça') clearChoiceKeys(d, /^race/);
        if (entry.cat === 'Classe') clearChoiceKeys(d, /^class/);
        if (entry.cat === 'Origem') clearChoiceKeys(d, /^origin/);
        applyLibToDraft(d, entry);
        queueSave(); render();
        if (['Raça', 'Classe', 'Origem'].includes(entry.cat)) {
          openT20Choices(d, { includeSpells: true, focus: 'lib-' + entry.cat });
        } else {
          alert('“' + entry.name + '” entrou na ficha de ' + (d.name || 'Tormenta 20') + '.');
        }
        break;
      }
      case 'free-die': {
        var sides = Number(b.getAttribute('data-sides'));
        run(apiCall('/api/roll', { expr: '1d' + sides, label: 'd' + sides,
          characterName: '' }).then(function (r) {
          S.lastRoll = { total: r.roll.total, detail: r.roll.detail, label: 'd' + sides };
          render();
        }));
        break;
      }
      case 'free-roll': {
        var expr2 = el('t20Expr').value.trim();
        if (!expr2) break;
        run(apiCall('/api/roll', { expr: expr2, label: expr2,
          characterName: '' }).then(function (r) {
          S.lastRoll = { total: r.roll.total, detail: r.roll.detail, label: expr2 };
          render();
        }));
        break;
      }
      case 'camp-open':
        // Mapa/chat/gaveta são os de sempre: entra pela sala compartilhada.
        if (window.CodexSystem) CodexSystem.openCampaign(Number(b.getAttribute('data-id')));
        break;
      case 'camp-create': {
        var cname = el('t20CampName').value.trim();
        var pass = el('t20CampPass').value, pass2 = el('t20CampPass2').value;
        if (!cname) { alert('Dê um nome pra campanha.'); break; }
        if (pass.length < 4) { alert('Senha de mestre com pelo menos 4 caracteres.'); break; }
        if (pass !== pass2) { alert('As senhas de mestre não conferem.'); break; }
        run(apiCall('/api/campaigns', { name: cname,
          description: el('t20CampDesc').value, gmPassword: pass })
          .then(function () {
            S.campMsg = 'Campanha criada! Compartilhe o código dela com os jogadores.';
            if (window.CodexSystem) return CodexSystem.refreshCampaigns();
          }).then(render));
        break;
      }
      case 'camp-join': {
        var code = el('t20JoinCode').value.trim();
        if (!code) break;
        run(apiCall('/api/campaigns/join', { code: code }).then(function () {
          S.campMsg = 'Pedido enviado: o mestre precisa permitir sua entrada.';
          if (window.CodexSystem) return CodexSystem.refreshCampaigns();
        }).then(render));
        break;
      }
      // ----- guiada -----
      case 'wiz-cancel': S.wizard = null; render(); break;
      case 'wiz-back': S.wizard.step--; render(); break;
      case 'wiz-next': S.wizard.step++; render(); break;
      case 'wiz-attr': {
        var wd = S.wizard.draft, at = b.getAttribute('data-attr');
        wd.attributes[at] = Math.max(-1, Math.min(4,
          (wd.attributes[at] || 0) + Number(b.getAttribute('data-d'))));
        render(); break;
      }
      case 'wiz-skill': {
        var wd2 = S.wizard.draft, skn = b.getAttribute('data-skill');
        var ii = wd2.trained.indexOf(skn);
        if (ii >= 0) wd2.trained.splice(ii, 1); else wd2.trained.push(skn);
        render(); break;
      }
      case 'wiz-pick': {
        var wd3 = S.wizard.draft;
        var ent = LIB.find(function (x) {
          return x.name === b.getAttribute('data-name') &&
            x.cat === b.getAttribute('data-cat');
        });
        if (!ent) break;
        var exists = ent.cat === 'Poder'
          ? wd3.powers.some(function (p) { return p.name === ent.name; })
          : wd3.spells.some(function (s) { return s.name === ent.name; });
        if (exists) {
          if (ent.cat === 'Poder') wd3.powers = wd3.powers.filter(function (p) { return p.name !== ent.name; });
          else wd3.spells = wd3.spells.filter(function (s) { return s.name !== ent.name; });
        } else applyLibToDraft(wd3, ent);
        render(); break;
      }
      case 'wiz-finish': {
        if (S.creating) break;
        var fd = S.wizard.draft;
        if (!fd.name.trim()) {
          S.wizErr = 'dê um nome pro herói no passo de revisão.';
          render(); alert('Dê um nome pro herói.'); break;
        }
        S.wizErr = '';
        var pending = t20PendingChoices(fd);
        if (pending.length && !confirm(
          'Ainda faltam escolhas obrigatórias: ' +
          pending.map(function (x) { return x.title; }).join(' · ') +
          '.\n\nCriar mesmo assim e decidir depois na ficha?')) {
          openT20Choices(fd, { guided: true, includeSpells: true,
            focus: 'wizard-finish' });
          break;
        }
        ['Raça', 'Classe', 'Origem'].forEach(function (cat) {
          var nm = cat === 'Raça' ? fd.race : cat === 'Classe' ? fd.className : fd.origin;
          var ent2 = LIB.find(function (x) { return x.cat === cat && x.name === nm; });
          if (ent2) applyLibToDraft(fd, ent2);
        });
        if (fd.__raceBonusRace !== fd.race ||
            fd.__raceChoiceKey !== JSON.stringify(
              (fd.progressionChoices || {}).raceAttributes || [])) {
          var oldBonus = fd.__raceBonusAppliedMap || {};
          Object.keys(oldBonus).forEach(function (k) {
            fd.attributes[k] = (fd.attributes[k] || 0) - oldBonus[k];
          });
          var newBonus = fixedRaceBonus(fd.race);
          var chosenBonus = parseRaceAttributeBonus(
            (fd.progressionChoices || {}).raceAttributes || []);
          Object.keys(chosenBonus).forEach(function (k) {
            newBonus[k] = (newBonus[k] || 0) + chosenBonus[k];
          });
          Object.keys(newBonus).forEach(function (k) {
            fd.attributes[k] = (fd.attributes[k] || 0) + newBonus[k];
          });
          fd.__raceBonusAppliedMap = newBonus;
          fd.__raceBonusRace = fd.race;
          fd.__raceChoiceKey = JSON.stringify(
            (fd.progressionChoices || {}).raceAttributes || []);
          fd.__raceBonusApplied = true;
        }
        // Reaplica as decisões por cima dos traços/benefícios do catálogo.
        applyT20ChoiceValues(fd, Object.assign({}, fd.progressionChoices || {}),
          { guided: true });
        var fder = derived(fd);
        fd.hpCur = fder.hpMax; fd.pmCur = fder.pmMax;
        if (!fd.attacks.length) {
          fd.attacks = [{ name: 'Ataque básico',
            skill: fd.trained.includes('Pontaria') &&
              !fd.trained.includes('Luta') ? 'Pontaria' : 'Luta',
            bonus: 0, damage: '1d6',
            damageBonus: fd.attributes.for || 0, crit: '20/x2',
            range: 'corpo a corpo', notes: '' }];
        }
        S.creating = true; render();
        apiCall('/api/tormenta', { data: fd }).then(function (r) {
          S.creating = false; S.wizErr = '';
          S.wizard = null;
          S.draft = normalize(r.sheet.data); S.draftId = r.sheet.id;
          S.saveState = 'salvo ✓';
          return load();
        }).then(render).catch(function (e) {
          // Nunca travar em silêncio: erro visível na guiada + alerta.
          S.creating = false;
          S.wizErr = e.message || 'erro inesperado ao criar a ficha.';
          render();
          alert('Não deu pra criar o personagem: ' + S.wizErr);
        });
        break;
      }
    }
  }
  function onInput(e) {
    var t = e.target;
    if (t.id === 't20GmCampaign') {
      S.gmCampaignId = Number(t.value) || null; render(); return;
    }
    if (t.hasAttribute && t.hasAttribute('data-t20-enh') && S.draft) {
      var parts = t.getAttribute('data-t20-enh').split(':');
      var spell = S.draft.spells[Number(parts[0])];
      if (spell) {
        spell.selectedEnhancements = spell.selectedEnhancements || [];
        var xi = Number(parts[1]);
        if (t.checked && !spell.selectedEnhancements.includes(xi)) {
          spell.selectedEnhancements.push(xi);
        }
        if (!t.checked) {
          spell.selectedEnhancements =
            spell.selectedEnhancements.filter(function (x) { return x !== xi; });
        }
        queueSave();
      }
      return;
    }
    if (t.id === 't20WizQ' && S.wizard) { S.wizard.q = t.value; render();
      var wq = el('t20WizQ');
      if (wq) { wq.focus(); wq.setSelectionRange(wq.value.length, wq.value.length); }
      return;
    }
    if (t.id === 't20WizSrc' && S.wizard) { S.wizard.src = t.value; render(); return; }
    if (t.id === 't20LibQ') { S.libQ = t.value; render();
      var q = el('t20LibQ');
      if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
      return;
    }
    if (S.wizard && t.hasAttribute('data-t20w')) {
      var wk = t.getAttribute('data-t20w');
      var wd = S.wizard.draft;
      var previous = wd[wk];
      wd[wk] = wk === 'level'
        ? Math.max(1, Math.min(20, Number(t.value) || 1)) : t.value;
      if (wk === 'className' && previous !== wd.className) {
        // Trocar de classe remarca as perícias fixas dela e limpa as
        // escolhas da classe anterior (raça/origem ficam).
        clearChoiceKeys(wd, /^class/);
        var c = clsOf(wd);
        wd.trained = c.fixed.slice();
        ((wd.progressionChoices || {}).raceSkills || [])
          .forEach(function (n) { addTrained(wd, n); });
      }
      if (wk === 'race' && previous !== wd.race) clearChoiceKeys(wd, /^race/);
      if (wk === 'origin' && previous !== wd.origin) {
        clearChoiceKeys(wd, /^origin/);
      }
      // Nome/divindade: só grava no rascunho. Re-renderizar a cada
      // tecla recriava o campo, perdia o foco e parecia travado.
      if (wk === 'name' || wk === 'deity') return;
      if (wk === 'level' && e.type !== 'change') return;
      render();
      if (['race', 'className', 'origin'].includes(wk) ||
          (wk === 'level' && e.type === 'change')) {
        openT20Choices(wd, { guided: true, includeSpells: true,
          focus: 'wizard-' + wk });
      }
      return;
    }
    if (!S.draft || !t.hasAttribute('data-t20f')) return;
    var k = t.getAttribute('data-t20f');
    var previousValue = S.draft[k];
    if (k === 'armorHeavy') {
      S.draft.armorHeavy = !!t.checked;
      queueSave(); render();
      return;
    }
    if (['level', 'armorBonus', 'shieldBonus', 'defenseOther', 'pmBonus',
        'tibares', 'tempHp'].includes(k)) {
      S.draft[k] = Number(t.value) || 0;
      if (k === 'level') {
        S.draft.level = Math.max(1, Math.min(20, S.draft.level || 1));
      }
    } else if (k === 'hpMaxManual' || k === 'pmMaxManual') {
      S.draft[k] = t.value === '' ? null : Number(t.value);
    } else if (k === 'campaignId') {
      S.draft.campaignId = t.value ? Number(t.value) : null;
      window.__t20CampaignId = S.draft.campaignId;
      if (window.RollHistory) RollHistory.refresh();
    } else if (/Text$/.test(k)) {
      S.draft[k.replace(/Text$/, '')] = t.value.split(',')
        .map(function (x) { return x.trim(); }).filter(Boolean);
    } else {
      S.draft[k] = t.value;
    }
    queueSave();
    if (['race', 'className', 'origin', 'level', 'armorBonus', 'shieldBonus',
        'defenseOther', 'pmBonus', 'hpMaxManual', 'pmMaxManual'].includes(k)) {
      render();
    }
    if (previousValue !== S.draft[k] &&
        (['race', 'className'].includes(k) ||
         (k === 'origin' && LIB.some(function (x) {
           return x.cat === 'Origem' && x.name === S.draft.origin;
         })) ||
         (k === 'level' && e.type === 'change' &&
          S.draft.level > Number(previousValue || 1)))) {
      if (k === 'race') clearChoiceKeys(S.draft, /^race/);
      if (k === 'className') clearChoiceKeys(S.draft, /^class/);
      if (k === 'origin') clearChoiceKeys(S.draft, /^origin/);
      var levelDefs = null;
      if (k === 'level' && window.CODEX_CHOICES) {
        levelDefs = [];
        for (var lv = Number(previousValue || 1) + 1;
             lv <= S.draft.level; lv++) {
          levelDefs = levelDefs.concat(CODEX_CHOICES.t20LevelChoices(
            S.draft.className, lv, {
              schools: (S.draft.progressionChoices || {}).classSchools || [],
              excludePowers: S.draft.powers.map(function (p) { return p.name; }),
              excludeSpells: S.draft.spells.map(function (sp) { return sp.name; })
            }));
        }
      }
      openT20Choices(S.draft, { includeSpells: true, defs: levelDefs,
        focus: 'sheet-' + k });
    }
  }
  function install() {
    var host = el('t20Root');
    if (!host || host.__t20Wired) return;
    host.__t20Wired = true;
    var guard = function (fn) {
      return function (e) {
        try { fn(e); } catch (err) {
          S.creating = false;
          S.wizErr = err.message || String(err);
          try { render(); } catch (e2) { /* mantém o alerta abaixo */ }
          alert('Algo impediu a ação: ' + S.wizErr);
        }
      };
    };
    host.addEventListener('click', guard(onClick));
    host.addEventListener('input', guard(onInput));
    host.addEventListener('change', guard(onInput));
  }
  window.TormentaPanel = {
    open: function () {
      install();
      S.view = 'chars';
      render();
      load().then(render);
    },
    render: render
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', install);
  } else install();
})();
