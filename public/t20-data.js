// CODEX — dados de referência Tormenta20 (ferramenta de fã, sem vínculo
// oficial). Nomes, números e fatos de regra acompanhados de resumos
// explicativos escritos para este projeto; nenhum texto de livro é
// reproduzido. Onde um detalhe varia por suplemento/edição ou não pôde
// ser confirmado, o resumo fica genérico e o campo vai vazio/genérico —
// confira sempre no livro da sua mesa antes de fechar uma ficha.
(function () {
  'use strict';
  function F(level, name, summary, pm) {
    var o = { level: level, name: name, summary: summary };
    if (pm != null) o.pm = pm;
    return o;
  }
  // Completa os níveis sem marco fixo com a escolha de poder de classe,
  // que é o ritmo normal de progressão: quase todo nível rende um poder.
  function prog(className, fixed) {
    // Poder de classe em TODO nível do 2º ao 20º, além das habilidades
    // fixas daquele nível (pode trocar por poder geral).
    var out = fixed.slice();
    for (var lv = 2; lv <= 20; lv++) {
      out.push(F(lv, 'Poder de ' + className,
        'Escolha um poder da lista da classe cujos pré-requisitos você cumpra (ou um poder geral no lugar); é assim que a classe se especializa nível a nível.'));
    }
    return out.sort(function (a, b) { return a.level - b.level; });
  }
  function race(name, attributes, size, speed, summary, abilities, source) {
    return { name: name, attributes: attributes, size: size, speed: speed,
      summary: summary, abilities: abilities, source: source || 'básico' };
  }

  var races = [
    race('Humano', '+1 em três atributos diferentes à escolha', 'Médio', '9m',
      'O povo mais numeroso e adaptável de Arton. Não tem um truque racial único: compensa com liberdade total de atributos e um talento extra, servindo a qualquer classe.',
      ['Versátil: além dos atributos, recebe uma perícia treinada ou um poder geral extra.']),
    race('Anão', 'Constituição +2, Sabedoria +1, Destreza −1', 'Médio', '6m',
      'Povo das montanhas, longevo, teimoso e ligado a clãs e ao trabalho com pedra e metal. Lento para correr, dificílimo de derrubar.',
      ['Visão no escuro.', 'Resistência a venenos e a dano de alguns tipos conforme a ficha racial.', 'Conhecimento de pedra: bônus para notar armadilhas e segredos em construções de pedra.', 'Devagar e sempre: deslocamento curto, mas não é reduzido por armadura/carga como o normal.']),
    race('Dahllan', 'Sabedoria +2, Destreza +1, Inteligência −1', 'Médio', '9m',
      'Descendentes de dríades, meio gente e meio planta. Calmas, longevas e ligadas às florestas; muitas viram druidas ou curandeiras.',
      ['Empatia com plantas e animais: comunicação simples com flora/fauna.', 'Armadura natural leve de casca/cipós (bônus de Defesa).', 'Magia inata ligada à natureza (ex.: controlar plantas) pagando PM.']),
    race('Elfo', 'Inteligência +2, Destreza +1, Constituição −1', 'Médio', '12m',
      'Graciosos, longevos e orgulhosos, com sentidos aguçados e afinidade natural com magia arcana. Frágeis no corpo, rápidos e precisos.',
      ['Visão na penumbra e sentidos aguçados (Percepção).', 'Graça feérica: resistência a encantamentos e sono mágico.', 'Magia inata arcana simples, pagando PM.']),
    race('Goblin', 'Destreza +2, Inteligência +1, Carisma −1', 'Pequeno', '9m',
      'Pequenos, espertos e engenhosos, mestres de improvisar e de sobreviver onde outros desistem. Ótimos ladinos e inventores.',
      ['Visão no escuro.', 'Engenhoso: bônus em perícias de improviso/engenhoca (ex.: Ladinagem/Ofício).', 'Pequeno e ágil: bônus de Defesa/furtividade pelo tamanho.']),
    race('Lefou', 'Atributos variados (escolha), Carisma −1 em geral', 'Médio', '9m',
      'Gente tocada pela Tormenta ainda no ventre: nascem com marcas da corrupção — chifres, olhos estranhos, pele incomum — e poderes que ninguém pediu.',
      ['Cria da Tormenta: escolha poderes de tormenta raciais (carapaça, garras, sentidos estranhos etc.).', 'Deformidade: cada lefou tem um traço físico marcante; socialmente, costuma gerar medo.']),
    race('Minotauro', 'Força +2, Constituição +1, Sabedoria −1', 'Médio', '9m',
      'Povo bovino forte e orgulhoso, de cultura militar e senso de honra rígido. Chifres, faro e uma memória lendária para caminhos.',
      ['Chifres: ataque natural corpo a corpo.', 'Faro apurado e senso de direção em labirintos.', 'Couro grosso: bônus de Defesa natural.']),
    race('Qareen', 'Carisma +2, Inteligência +1, Sabedoria −1', 'Médio', '9m',
      'Descendentes de gênios elementais: exóticos, carismáticos e com um desejo no sangue. A magia responde a eles quase como a um pedido.',
      ['Desejo inato: magia simples ligada ao elemento ancestral, pagando PM.', 'Resistência ao elemento do ancestral (fogo, frio, eletricidade ou ácido).', 'Presença marcante: bônus social em situações de encanto/negociação.']),
    race('Golem', 'Força +2, Constituição +1, Carisma −1', 'Médio', '9m',
      'Construtos criados por magos e inventores que ganharam consciência. Corpo de pedra, metal ou madeira: não comem, não dormem, não sangram.',
      ['Construto: imune a veneno, doença, sono e efeitos que só afetam seres vivos (com limites).', 'Corpo resistente: redução de dano e Defesa natural.', 'Não se cura como gente: precisa de reparos (Ofício) ou magias específicas.']),
    race('Hynne', 'Destreza +2, Carisma +1, Força −1', 'Pequeno', '6m',
      'Pequeninos sortudos e bon-vivants, difíceis de acertar e ainda mais difíceis de manter presos ou tristes. A sorte anda com eles.',
      ['Sortudo: pode rolar de novo um teste pagando PM (limite por cena/dia).', 'Pequeno: bônus de Defesa e Furtividade.', 'Arremesso certeiro: bônus com armas de arremesso/funda.']),
    race('Kliren', 'Inteligência +2, Carisma +1, Força −1', 'Pequeno', '6m',
      'Meio-gnomos curiosos e falantes, apaixonados por engenhocas, histórias e qualquer botão que não deviam apertar.',
      ['Híbrido: conta como humano e gnomo para efeitos que distinguem.', 'Engenhoso: bônus em Ofício e para lidar com mecanismos.', 'Curiosidade: bônus em Conhecimento/Investigação de coisas novas.']),
    race('Medusa', 'Destreza +2, Carisma +1', 'Médio', '9m',
      'Mulheres com serpentes no lugar dos cabelos e um olhar que paralisa. Temidas e fascinantes; o veneno e a presença fazem o resto.',
      ['Olhar atordoante: gastar PM para atordoar quem cruza o olhar (Vontade nega).', 'Serpentes: mordidas venenosas como ataque/ameaça próxima.', 'Presença perigosa: bônus em Intimidação.']),
    race('Osteon', 'Atributos variados (escolha), Constituição −1 em geral', 'Médio', '9m',
      'Esqueletos que mantiveram a consciência e fragmentos da vida passada. Não respiram, não comem, não sentem dor como os vivos.',
      ['Morto-vivo consciente: imune a veneno, doença, fadiga e efeitos de corpo vivo (com limites).', 'Memória póstuma: perícia/poder herdado da vida anterior.', 'Ossos resistentes: redução contra certos tipos de dano; vulnerável a outros.']),
    race('Sereia/Tritão', 'Carisma +2, Destreza +1', 'Médio', '9m (natação maior)',
      'Povo do mar, metade gente e metade peixe. Em terra são exóticos; na água, ninguém os acompanha. O canto deles encanta.',
      ['Anfíbio: respira e nada sob a água sem esforço.', 'Canto encantador: gastar PM para fascinar ouvintes (Vontade nega).', 'Cauda forte: deslocamento em terra mais lento que na água.']),
    race('Sílfide', 'Carisma +2, Destreza +1, Força −2', 'Minúsculo', '6m (voo)',
      'Fadinhas minúsculas, luminosas e travessas. Voam, brilham e tratam o mundo como um brinquedo — até a Tormenta aparecer.',
      ['Asas: voo próprio.', 'Brilho feérico: luz e magia inata simples pagando PM.', 'Minúscula: difícil de acertar/pegar, mas carrega pouco e bate fraco.']),
    race('Suraggel (Aggelus)', 'Sabedoria +2, Carisma +1', 'Médio', '9m',
      'Descendentes de seres celestiais: traços luminosos, presença serena e um chamado para proteger. A luz no sangue cobra postura.',
      ['Luz celestial: magia inata de luz/proteção pagando PM.', 'Resistência a dano de trevas/energia negativa.', 'Presença inspiradora: bônus social com quem busca esperança.']),
    race('Suraggel (Sulfure)', 'Destreza +2, Inteligência +1', 'Médio', '9m',
      'Descendentes de seres infernais: chifres, cauda ou olhos de brasa e uma astúcia natural. O preconceito vem junto, queiram ou não.',
      ['Trevas inatas: magia inata de sombra/engano pagando PM.', 'Resistência a fogo.', 'Astúcia: bônus em Enganação/Furtividade.']),
    race('Trog', 'Constituição +2, Força +1, Inteligência −1', 'Médio', '9m',
      'Répteis das cavernas, fortes e resistentes, com escamas, faro e um fedor defensivo famoso. Rústicos, mas leais aos seus.',
      ['Escamas: Defesa natural.', 'Faro e visão no escuro.', 'Mau cheiro: gastar PM para enjoar quem está perto (Fortitude nega).']),
    // Suplementos (Heróis de Arton e afins) — resumo genérico quando o
    // detalhe fino varia; confirme atributos no livro da mesa.
    race('Centauro', 'Força e Sabedoria em destaque', 'Grande', '12m',
      'Meio gente, meio cavalo: veloz, forte e ligado às planícies. Arquearia montada neles mesmos.',
      ['Corpo equino: velocidade e carga grandes; dificuldade em escadas/lugares apertados.', 'Coice como ataque natural.'], 'suplemento'),
    race('Gnoll', 'Força e Constituição em destaque', 'Médio', '9m',
      'Hienas humanoides de matilha, ferozes e famintas. Em Arton, alguns rompem com a brutalidade do bando.',
      ['Mordida natural.', 'Faro e instinto de matilha: bônus lutando cercado de aliados.'], 'suplemento'),
    race('Harpia', 'Destreza e Carisma em destaque', 'Médio', '6m (voo)',
      'Mulheres-pássaro de canto hipnótico e garras afiadas. O céu é delas; a reputação, nem sempre.',
      ['Voo com asas.', 'Canto que atrai/fascina (Vontade nega).'], 'suplemento'),
    race('Kallyanach', 'Atributos variados', 'Médio', '9m',
      'Descendentes de dragões ligados a Kallyadranoch: escamas, sopro e orgulho draconiano em corpo humanoide.',
      ['Sopro elemental pagando PM.', 'Escamas: Defesa natural e resistência ao próprio elemento.'], 'suplemento'),
    race('Moreau', 'Atributos conforme o animal', 'Médio', '9m',
      'Gente com traços fortes de um animal — lobo, coruja, gato etc. Cada linhagem muda sentidos, garras e temperamento.',
      ['Traços animais: sentidos, garras/mordida ou mobilidade conforme a linhagem.'], 'suplemento'),
    race('Nagah', 'Carisma e Destreza em destaque', 'Médio', '9m',
      'Povo serpente de cultura antiga e veneno respeitado. Elegantes, pacientes e perigosas quando encurraladas.',
      ['Veneno próprio.', 'Corpo serpentino: escalar/nadar e constrição conforme a ficha.'], 'suplemento'),
    race('Orc', 'Força e Constituição em destaque', 'Médio', '9m',
      'Fortes, diretos e acostumados a serem julgados pela fama. Um orc herói carrega a própria reputação nas costas.',
      ['Visão no escuro.', 'Fúria/firmeza: bônus para continuar lutando ferido.'], 'suplemento'),
    race('Tabrachi', 'Destreza em destaque', 'Médio', '9m',
      'Povo felino ágil e curioso, de reflexos rápidos e queda sempre em pé (quase sempre).',
      ['Garras retráteis.', 'Equilíbrio e salto felinos: bônus em Acrobacia/queda.'], 'suplemento'),
    race('Tengu', 'Destreza e Sabedoria em destaque', 'Médio', '9m',
      'Povo corvo de Tamu-ra e além: bicudos, observadores e com talento para imitar vozes e sons.',
      ['Mimetismo vocal.', 'Planar com asas curtas (não voo completo, em geral).'], 'suplemento'),
    race('Elfo-do-Mar', 'Destreza e Constituição em destaque', 'Médio', '9m (natação)',
      'Elfos adaptados ao oceano: respiram na água, enxergam no fundo escuro e guardam rotas que ninguém mapeou.',
      ['Anfíbio e natação forte.', 'Sentidos aguçados também sob a água.'], 'suplemento'),
    race('Anão da Colina / outras linhagens', 'Varia por linhagem', 'Médio', 'varia',
      'Suplementos trazem linhagens e variantes das raças básicas (anões, elfos, humanos de regiões específicas). Use a raça base e troque os traços indicados pela linhagem.',
      ['Troca de traços raciais conforme a linhagem escolhida.'], 'suplemento')
  ];

  function cls(name, hp, hpLevel, pm, key, fixed, choose, list, summary, features, prof) {
    return { name: name, hp: hp, hpLevel: hpLevel, pm: pm, key: key,
      fixed: fixed, choose: choose, list: list, summary: summary,
      proficiencies: prof || '', features: prog(name, features) };
  }
  var classes = [
    cls('Arcanista', 8, 2, 6, 'int', ['Misticismo', 'Vontade'], 1,
      ['Conhecimento', 'Iniciativa', 'Ofício', 'Percepção'],
      'Mestre da magia arcana em três caminhos: bruxo (foco), feiticeiro (linhagem) ou mago (grimório). Maior reserva de PM do jogo e o corpo mais frágil: posição e preparo são a armadura dele.',
      [F(1, 'Caminho do arcanista', 'Escolha bruxo, feiticeiro ou mago: define como aprende/recupera magias e um benefício próprio (foco que barateia magias, linhagem com poderes, ou grimório com mais magias conhecidas).'),
       F(1, 'Magias arcanas', 'Conjura magias arcanas; começa com magias de 1º círculo e aprende círculos maiores conforme sobe de nível (2º no 5º, 3º no 9º, 4º no 13º, 5º no 17º, em ritmo aproximado). Aprimoramentos gastam PM extra até o limite do nível.'),
       F(5, 'Magia de 2º círculo', 'Desbloqueia o segundo círculo arcano: invisibilidade, teia, força do touro e afins.'),
       F(9, 'Magia de 3º círculo', 'Bola de fogo, voo, dissipar magia: o arcanista vira artilharia e utilidade de grupo.'),
       F(13, 'Magia de 4º círculo', 'Muralhas, tentáculos, polimorfia: controle de campo em escala grande.'),
       F(17, 'Magia de 5º círculo', 'Teletransporte, desejo e efeitos que mudam a campanha.'),
       F(20, 'Alta arcana', 'Domínio supremo: conjura com desconto/força extra e trata PM como ferramenta quase infinita nas cenas decisivas.')],
      'Armas simples; sem armaduras (em geral).'),
    cls('Bárbaro', 24, 6, 3, '', ['Fortitude', 'Luta'], 4,
      ['Adestramento', 'Atletismo', 'Cavalgar', 'Iniciativa', 'Intimidação', 'Ofício', 'Percepção', 'Pontaria', 'Sobrevivência'],
      'Fúria, instinto e o maior PV do jogo. Não é “burro que bate”: é o herói que aguenta o que derruba os outros e devolve com juros.',
      [F(1, 'Fúria', 'Gaste PM para entrar em fúria por uma cena: bônus em dano corpo a corpo e resistência a dano, mas sem conjurar nem usar perícias de paciência.', 1),
       F(2, 'Instinto selvagem', 'Reflexos e percepção de perigo: bônus em Iniciativa/Percepção e contra ser pego desprevenido.'),
       F(5, 'Fúria maior', 'A fúria fica mais forte e/ou mais barata conforme os poderes escolhidos.'),
       F(10, 'Pele de pedra (poderes)', 'Poderes de classe podem dar redução de dano permanente: o bárbaro vira muralha viva.'),
       F(20, 'Fúria titânica', 'No auge, a fúria torna o bárbaro quase impossível de derrubar enquanto ele ainda estiver de pé batendo.')],
      'Armas simples e marciais; armaduras leves e médias; escudos.'),
    cls('Bardo', 12, 3, 4, 'car', ['Atuação', 'Reflexos'], 6,
      ['Acrobacia', 'Cavalgar', 'Conhecimento', 'Diplomacia', 'Enganação', 'Furtividade', 'Iniciativa', 'Intuição', 'Investigação', 'Jogatina', 'Ladinagem', 'Luta', 'Misticismo', 'Nobreza', 'Percepção', 'Pontaria', 'Religião'],
      'Artista, espião, diplomata e conjurador num pacote só. Inspira o grupo, sabe um pouco de tudo e resolve com palavra o que espada não resolve.',
      [F(1, 'Inspiração', 'Gaste PM e uma ação para inspirar aliados: bônus em testes/ataques/dano conforme os poderes de inspiração escolhidos.', 1),
       F(1, 'Magias arcanas (bardo)', 'Conjura uma seleção arcana de encanto, ilusão e suporte; círculos sobem mais devagar que o arcanista.'),
       F(3, 'Conhecimento de bardo', 'Bônus amplo em Conhecimento e para identificar lendas, itens e criaturas.'),
       F(7, 'Inspirações maiores', 'Novos usos: curar moral, assustar, acelerar aliados ou virar o teste decisivo.'),
       F(20, 'Obra-prima', 'A performance perfeita: inspiração em escala de exército/cena inteira.')],
      'Armas simples e algumas marciais leves; armaduras leves.'),
    cls('Bucaneiro', 16, 4, 3, '', ['Reflexos'], 4,
      ['Acrobacia', 'Atletismo', 'Atuação', 'Diplomacia', 'Enganação', 'Furtividade', 'Iniciativa', 'Intimidação', 'Jogatina', 'Ladinagem', 'Luta', 'Ofício', 'Percepção', 'Pilotagem', 'Pontaria'],
      'Espadachim audacioso de capa e sorriso: Carisma vira Defesa, a sorte vira recurso e cada duelo é um espetáculo.',
      [F(1, 'Audácia', 'Some Carisma (limitado pelo nível) na Defesa quando sem armadura pesada/escudo: estilo é armadura.'),
       F(1, 'Insolência / sorte', 'Gaste PM para bônus em testes sociais e de ousadia, ou para transformar quase-erro em acerto narrativo.', 1),
       F(3, 'Esgrima', 'Poderes de duelo: aparar, ripostar, desarmar e lutar melhor com uma arma leve na mão.'),
       F(7, 'Panache', 'Feitos impossíveis com PM: balançar no lustre, atirar no chapéu, sair ileso da explosão.'),
       F(20, 'Lenda dos sete mares', 'Audácia e sorte no teto: o bucaneiro vira história que contam em taverna.')],
      'Armas simples e marciais leves; armaduras leves.'),
    cls('Caçador', 16, 4, 4, '', ['Sobrevivência'], 6,
      ['Acrobacia', 'Adestramento', 'Atletismo', 'Cavalgar', 'Cura', 'Fortitude', 'Furtividade', 'Iniciativa', 'Investigação', 'Luta', 'Ofício', 'Percepção', 'Pontaria', 'Reflexos'],
      'Rastreador, armeiro de armadilhas e caçador de presas marcadas. Fora da cidade ele é o mapa; dentro, é quem nota a emboscada.',
      [F(1, 'Marca da presa', 'Marque um alvo: bônus de ataque/dano e para rastreá-lo até a presa cair ou você trocar de marca.', 1),
       F(1, 'Rastreador', 'Bônus em Sobrevivência/Percepção para seguir rastros, achar água/comida e evitar perigos naturais.'),
       F(3, 'Armadilhas', 'Prepara armadilhas de caça/combate com Ofício/Sobrevivência: dano, imobilização ou alarme.'),
       F(5, 'Companheiro animal (poder)', 'Poderes podem dar um parceiro animal que luta e fareja ao seu lado.'),
       F(20, 'Predador supremo', 'A presa marcada praticamente não escapa: dano e rastreio no limite.')],
      'Armas simples e marciais; armaduras leves e médias; escudos.'),
    cls('Cavaleiro', 20, 5, 3, '', ['Fortitude', 'Luta'], 2,
      ['Adestramento', 'Atletismo', 'Cavalgar', 'Diplomacia', 'Guerra', 'Iniciativa', 'Intimidação', 'Nobreza', 'Percepção'],
      'Protetor de armadura pesada e código de honra. Posturas de baluarte fazem dele a parede entre o monstro e o grupo.',
      [F(1, 'Código de honra', 'Segue um código (honra, ordem, senhor): quebrá-lo custa PM/benefícios até se redimir. Em troca, presença e poderes de postura.'),
       F(1, 'Baluarte', 'Postura defensiva gastando PM: bônus de Defesa/resistência e proteção a aliados adjacentes.', 1),
       F(3, 'Montaria / estandarte (poderes)', 'Poderes de cavaleiro montado, desafio e comando em campo.'),
       F(7, 'Desafio', 'Força um inimigo a encará-lo: penalidade para atacar outros alvos.'),
       F(20, 'Campeão lendário', 'Baluarte e honra no auge: o cavaleiro segura sozinho uma passagem contra um exército.')],
      'Armas simples e marciais; todas as armaduras; escudos.'),
    cls('Clérigo', 16, 4, 5, 'sab', ['Religião', 'Vontade'], 2,
      ['Conhecimento', 'Cura', 'Diplomacia', 'Fortitude', 'Iniciativa', 'Intuição', 'Luta', 'Misticismo', 'Nobreza', 'Ofício', 'Percepção'],
      'Devoto de uma divindade: magia divina, cura, expulsão de mortos-vivos e presença real em combate. A fé é o recurso — e a obrigação.',
      [F(1, 'Devoto', 'Escolha uma divindade e seus domínios/poderes concedidos; deve seguir as obrigações da fé para manter os poderes.'),
       F(1, 'Magias divinas', 'Conjura magias divinas (cura, proteção, luz, punição); círculos sobem com o nível, até o 5º.'),
       F(1, 'Canalizar energia', 'Gaste PM para curar aliados ou ferir mortos-vivos em área, conforme a divindade.', 1),
       F(5, 'Magia de 2º círculo', 'Restauração, arma espiritual, proteção maior.'),
       F(9, 'Magia de 3º círculo', 'Curar ferimentos maior, dissipar, luz do dia.'),
       F(17, 'Magia de 5º círculo', 'Ressurreição, milagre e intervenção divina.'),
       F(20, 'Avatar da fé', 'A divindade age através do clérigo nas cenas decisivas.')],
      'Armas simples (e a arma da divindade); armaduras leves/médias (varia); escudos.'),
    cls('Druida', 16, 4, 4, 'sab', ['Sobrevivência', 'Vontade'], 4,
      ['Adestramento', 'Atletismo', 'Cavalgar', 'Conhecimento', 'Cura', 'Fortitude', 'Iniciativa', 'Intuição', 'Luta', 'Misticismo', 'Ofício', 'Percepção', 'Pontaria', 'Religião'],
      'Devoto da natureza selvagem: empatia com animais, magias de fera/planta/clima e poderes de forma animal nos níveis altos.',
      [F(1, 'Devoto da natureza', 'Segue o equilíbrio natural; poderes concedidos ligados a Allihanna/Oceano ou à própria natureza.'),
       F(1, 'Empatia selvagem', 'Comunica-se com animais e acalma feras com testes sociais adaptados.'),
       F(1, 'Magias divinas (druida)', 'Lista própria: cura, plantas, animais, clima e elementos; círculos até o 5º em ritmo de conjurador pleno/médio.'),
       F(5, 'Forma selvagem (poderes)', 'Poderes podem permitir assumir forma animal por PM, ganhando sentidos/movimento/ataques da fera.', 2),
       F(20, 'Guardião primordial', 'A natureza inteira responde: formas, clima e feras em escala lendária.')],
      'Armas simples naturais; armaduras leves/médias não metálicas (em geral); escudos.'),
    cls('Guerreiro', 20, 5, 3, '', ['Fortitude'], 2,
      ['Adestramento', 'Atletismo', 'Cavalgar', 'Guerra', 'Iniciativa', 'Intimidação', 'Luta', 'Ofício', 'Percepção', 'Pontaria', 'Reflexos'],
      'Especialista em armas e técnicas de combate. Ataque Especial transforma PM em precisão e dano; os poderes montam o estilo: tanque, duelista, arqueiro, líder de guerra.',
      [F(1, 'Ataque especial', 'Gaste PM antes de atacar para somar bônus no teste de ataque e/ou no dano daquele golpe.', 1),
       F(2, 'Estilo de combate (poderes)', 'Poderes de arma/escudo/arco/duas armas: o guerreiro escolhe uma identidade marcial.'),
       F(6, 'Ataque especial maior', 'Investir mais PM por golpe e desbloquear técnicas de área/controle.'),
       F(11, 'Mestre de armas', 'Críticos, dano e manobras em outro patamar com a arma favorita.'),
       F(20, 'Lenda marcial', 'Ataque especial e técnicas no teto: um exército de um homem só.')],
      'Armas simples e marciais; todas as armaduras; escudos.'),
    cls('Inventor', 12, 3, 4, 'int', ['Ofício', 'Vontade'], 4,
      ['Conhecimento', 'Cura', 'Diplomacia', 'Furtividade', 'Iniciativa', 'Investigação', 'Luta', 'Misticismo', 'Ofício', 'Percepção', 'Pilotagem', 'Pontaria'],
      'Engenhocas, alquimia, protótipos e um autômato talvez. Inteligência resolvendo o problema antes da espada — e explodindo às vezes.',
      [F(1, 'Engenhocas', 'Cria itens temporários/protótipos com Ofício: ferramentas, armas improvisadas e soluções de cena.'),
       F(1, 'Alquimia / protótipo', 'Prepara itens alquímicos ou um protótipo de arma/armadura melhor que o normal, com manutenção constante.'),
       F(3, 'Autômato (poder)', 'Poderes podem dar um parceiro mecânico que ajuda, carrega e luta.'),
       F(7, 'Invenções maiores', 'Armas de fogo, explosivos, armaduras mecanizadas e veículos conforme poderes.'),
       F(20, 'Gênio inventor', 'A invenção definitiva: tecnologia que muda a cena/campanha.')],
      'Armas simples (e de fogo, conforme poderes); armaduras leves.'),
    cls('Ladino', 12, 3, 4, '', ['Ladinagem', 'Reflexos'], 8,
      ['Acrobacia', 'Atletismo', 'Atuação', 'Cavalgar', 'Conhecimento', 'Diplomacia', 'Enganação', 'Furtividade', 'Iniciativa', 'Intimidação', 'Intuição', 'Investigação', 'Jogatina', 'Luta', 'Nobreza', 'Ofício', 'Percepção', 'Pontaria'],
      'Rei das perícias: furtividade, armadilhas, fechaduras, mentira e um ataque furtivo que encerra discussões. Evasão faz explosão virar brisa.',
      [F(1, 'Ataque furtivo', 'Dano extra quando ataca alvo desprevenido/flanqueado ou sem ser percebido; cresce com o nível.'),
       F(1, 'Especialista', 'Escolha perícias para rolar com bônus/rolar de novo gastando PM: onde o ladino foca, ele não erra.', 1),
       F(2, 'Evasão', 'Reflexos bem-sucedido contra dano em área pode anular o dano em vez de só reduzir.'),
       F(5, 'Talento ladino (poderes)', 'Truques: venenos, disfarce, fuga, roubo em combate, assassinato.'),
       F(20, 'Sombra lendária', 'Furtivo e perícias no teto: entra, pega, sai — ninguém viu.')],
      'Armas simples e marciais leves; armaduras leves.'),
    cls('Lutador', 20, 5, 3, '', ['Fortitude', 'Luta'], 4,
      ['Acrobacia', 'Adestramento', 'Atletismo', 'Cavalgar', 'Enganação', 'Furtividade', 'Iniciativa', 'Intimidação', 'Ofício', 'Percepção', 'Pontaria', 'Reflexos'],
      'Briga de mãos vazias levada a arte: soco que vale por arma, golpe extra, agarrões e uma Defesa que dispensa armadura.',
      [F(1, 'Briga', 'Ataques desarmados causam dano sério (cresce com o nível) e não contam como improvisados.'),
       F(1, 'Golpe relâmpago', 'Gaste PM para um ataque desarmado extra na rodada.', 1),
       F(2, 'Casca grossa', 'Defesa/resistência sem armadura pesada: o corpo é a armadura.'),
       F(6, 'Técnicas (poderes)', 'Agarrar, derrubar, quebrar, contra-atacar: o lutador controla o corpo do inimigo.'),
       F(20, 'Punho lendário', 'Dano desarmado e técnicas no teto: derruba muralha no soco.')],
      'Armas simples; armaduras leves (em geral prefere nenhuma).'),
    cls('Nobre', 16, 4, 4, '', ['Vontade'], 4,
      ['Cavalgar', 'Conhecimento', 'Diplomacia', 'Enganação', 'Guerra', 'Iniciativa', 'Intimidação', 'Intuição', 'Investigação', 'Jogatina', 'Luta', 'Nobreza', 'Ofício', 'Percepção', 'Pontaria'],
      'Líder, negociador e comandante: palavras que movem a mesa e o campo de batalha. Riqueza, contatos e ordens que viram bônus para o grupo.',
      [F(1, 'Autoconfiança', 'Some Carisma (limitado) em testes sociais/defesa mental conforme a postura nobre.'),
       F(1, 'Palavra de ordem / inspirar', 'Gaste PM para dar bônus a um aliado ou comandar uma ação coordenada.', 1),
       F(3, 'Contatos e riqueza', 'Rede de favores, crédito e acesso a lugares que plebeu não entra.'),
       F(7, 'Comando de batalha', 'Ordens em área: aliados ganham movimento/ataque/bônus em massa.'),
       F(20, 'Soberano', 'Autoridade lendária: exércitos e cortes obedecem à palavra dele.')],
      'Armas simples e marciais; armaduras leves e médias; escudos.'),
    cls('Paladino', 20, 5, 3, 'car', ['Luta', 'Vontade'], 2,
      ['Adestramento', 'Atletismo', 'Cavalgar', 'Cura', 'Diplomacia', 'Fortitude', 'Guerra', 'Iniciativa', 'Intuição', 'Nobreza', 'Percepção', 'Religião'],
      'Guerreiro sagrado abençoado por uma divindade do bem/ordem: golpe divino, cura pelas mãos, aura que protege o grupo. O código é real e cobra.',
      [F(1, 'Abençoado', 'Segue uma divindade e um código; poderes concedidos e obrigações andam juntos.'),
       F(1, 'Golpe divino', 'Gaste PM ao acertar para dano extra radiante/sagrado, maior contra mortos-vivos e demônios.', 1),
       F(2, 'Cura pelas mãos', 'Toque que restaura PV gastando PM, sem precisar de magia preparada.', 1),
       F(5, 'Aura sagrada', 'Aliados próximos ganham bônus de resistência/Defesa conforme poderes.'),
       F(9, 'Magias divinas (paladino)', 'Algumas magias divinas de proteção/cura/punição nos níveis mais altos, conforme a progressão da mesa.'),
       F(20, 'Campeão divino', 'Golpe, aura e presença no teto: o mal recua só de vê-lo chegar.')],
      'Armas simples e marciais; todas as armaduras; escudos.')
  ];

  function origin(name, summary, benefits, items) {
    return { name: name, summary: summary, benefits: benefits,
      items: items || '' };
  }
  // Origem: escolha DOIS benefícios da lista (perícias treinadas e/ou
  // poderes gerais indicados) e comece com os itens dela.
  var origins = [
    origin('Acólito', 'Serviu num templo, aprendendo ritos, textos e paciência com fiéis.', ['Religião treinada', 'Vontade treinada', 'Cura treinada', 'Poder: Vontade de Ferro'], 'Símbolo sagrado, vestes de templo'),
    origin('Amigo dos Animais', 'Cresceu cercado de bichos e entende linguagem de fera melhor que de gente.', ['Adestramento treinada', 'Sobrevivência treinada', 'Percepção treinada', 'Poder: Parceiro (animal)'], 'Apito/ração para animais'),
    origin('Amnésico', 'Acordou sem passado — e o passado, um dia, cobra. Talentos surgem do nada.', ['Investigação treinada', 'Intuição treinada', 'Uma perícia qualquer treinada', 'Poder: Sortudo'], 'Um objeto misterioso do passado'),
    origin('Aristocrata', 'Nasceu em família nobre: etiqueta, heráldica e o peso do sobrenome.', ['Nobreza treinada', 'Diplomacia treinada', 'Cavalgar treinada', 'Poder: Torcida / contatos'], 'Roupas finas, anel de sinete'),
    origin('Artesão', 'Aprendeu um ofício com as mãos: forja, madeira, couro, pedra.', ['Ofício treinada', 'Conhecimento treinada', 'Poder: Foco em Perícia (Ofício)'], 'Ferramentas do ofício'),
    origin('Artista', 'Palcos, ruas ou cortes: vive de encantar plateias.', ['Atuação treinada', 'Enganação treinada', 'Acrobacia treinada', 'Poder: Torcida'], 'Instrumento ou material de arte'),
    origin('Assistente de Laboratório', 'Ajudava um mago/alquimista: vidros, reagentes e explosões controladas (quase).', ['Ofício (alquimia) treinada', 'Misticismo treinada', 'Conhecimento treinada'], 'Kit de alquimia simples'),
    origin('Batedor', 'Olhos da caravana/exército: ia na frente e voltava com notícias.', ['Percepção treinada', 'Furtividade treinada', 'Sobrevivência treinada', 'Poder: Sentidos Aguçados'], 'Binóculo simples/capa de viagem'),
    origin('Capanga', 'Músculo de aluguel de alguém perigoso. Saiu, mas o passado sabe o endereço.', ['Intimidação treinada', 'Luta treinada', 'Fortitude treinada', 'Poder: Ataque Poderoso'], 'Arma simples, roupas escuras'),
    origin('Charlatão', 'Vendeu cura milagrosa, mapa do tesouro e a ponte de Valkaria. Duas vezes.', ['Enganação treinada', 'Jogatina treinada', 'Atuação treinada', 'Poder: Foco em Perícia (Enganação)'], 'Disfarces e documentos falsos simples'),
    origin('Circense', 'Trapézio, malabarismo e fugir da cidade antes do amanhecer.', ['Acrobacia treinada', 'Atuação treinada', 'Reflexos treinada', 'Poder: Esquiva'], 'Roupa de apresentação'),
    origin('Criminoso', 'Roubos, contrabando ou arrombamento: a lei conhece seu nome.', ['Ladinagem treinada', 'Furtividade treinada', 'Enganação treinada', 'Poder: Saque Rápido'], 'Ferramentas de ladrão'),
    origin('Curandeiro', 'Ervas, bandagens e mãos firmes onde não havia clérigo.', ['Cura treinada', 'Sobrevivência treinada', 'Intuição treinada', 'Poder: Foco em Perícia (Cura)'], 'Kit de curandeiro/ervas'),
    origin('Eremita', 'Anos longe de todos: meditação, natureza e uma verdade incômoda.', ['Sobrevivência treinada', 'Vontade treinada', 'Religião treinada', 'Poder: Vontade de Ferro'], 'Cajado, manto gasto'),
    origin('Escravo', 'Fugiu ou foi libertado; cicatrizes e uma vontade de nunca mais ser de ninguém.', ['Fortitude treinada', 'Atletismo treinada', 'Furtividade treinada', 'Poder: Fortitude Maior'], 'Quase nada — e liberdade'),
    origin('Estudioso', 'Bibliotecas e mestres: sabe onde a resposta está escrita.', ['Conhecimento treinada', 'Misticismo treinada', 'Investigação treinada', 'Poder: Foco em Perícia (Conhecimento)'], 'Livros e material de escrita'),
    origin('Fazendeiro', 'Terra, estação e trabalho pesado desde criança.', ['Adestramento treinada', 'Atletismo treinada', 'Sobrevivência treinada', 'Poder: Fortitude Maior'], 'Ferramenta agrícola'),
    origin('Forasteiro', 'Veio de longe — outra cultura, outra língua, outros costumes.', ['Sobrevivência treinada', 'Percepção treinada', 'Uma perícia social treinada', 'Poder: Sentidos Aguçados'], 'Item típico da terra natal'),
    origin('Gladiador', 'Arenas e multidões: lutar virou espetáculo e profissão.', ['Luta treinada', 'Atuação treinada', 'Intimidação treinada', 'Poder: Torcida'], 'Arma de arena, cicatrizes'),
    origin('Guarda', 'Muralhas, patrulhas e prender bêbado em festa de colheita.', ['Percepção treinada', 'Luta treinada', 'Investigação treinada', 'Poder: Combate Defensivo'], 'Insígnia/apito de guarda'),
    origin('Herdeiro', 'Uma herança espera — dinheiro, terra, título ou um problema antigo.', ['Nobreza treinada', 'Diplomacia treinada', 'Conhecimento treinada', 'Poder: contatos/recursos'], 'Documento da herança'),
    origin('Herói Camponês', 'Salvou a vila uma vez e nunca mais conseguiu ser só mais um.', ['Atletismo treinada', 'Diplomacia treinada', 'Sobrevivência treinada', 'Poder: Heroísmo'], 'Presente da vila'),
    origin('Marujo', 'Convés, tempestade e porto: o mar ensina rápido ou mata.', ['Pilotagem treinada', 'Atletismo treinada', 'Acrobacia treinada', 'Poder: Reflexos Rápidos'], 'Corda, faca de marinheiro'),
    origin('Membro de Guilda', 'Uma guilda o formou — e cobra lealdade, taxas e favores.', ['Ofício treinada', 'Diplomacia treinada', 'Conhecimento treinada', 'Poder: contatos da guilda'], 'Símbolo da guilda'),
    origin('Mercador', 'Estradas, preços e olho para negócio (e para calote).', ['Diplomacia treinada', 'Intuição treinada', 'Jogatina treinada', 'Poder: Foco em Perícia (Diplomacia)'], 'Balança, amostras de mercadoria'),
    origin('Minerador', 'Túneis, picareta e ouvido para pedra prestes a cair.', ['Atletismo treinada', 'Ofício treinada', 'Percepção treinada', 'Poder: Fortitude Maior'], 'Picareta, lanterna'),
    origin('Nômade', 'Nunca teve endereço: tenda, rota e céu aberto.', ['Sobrevivência treinada', 'Cavalgar treinada', 'Percepção treinada', 'Poder: Sentidos Aguçados'], 'Tenda simples, montaria velha (talvez)'),
    origin('Pivete', 'Criança de rua: telhado, bolso alheio e fugir de guarda.', ['Furtividade treinada', 'Ladinagem treinada', 'Acrobacia treinada', 'Poder: Esquiva'], 'Estilingue e truques'),
    origin('Refugiado', 'Fugiu de guerra, Tormenta ou perseguição, carregando só o essencial.', ['Sobrevivência treinada', 'Furtividade treinada', 'Vontade treinada', 'Poder: Heroísmo'], 'Mochila com o essencial'),
    origin('Selvagem', 'Criado longe da civilização: floresta, tribo ou feras.', ['Sobrevivência treinada', 'Atletismo treinada', 'Percepção treinada', 'Poder: Sentidos Aguçados'], 'Arma rústica, peles'),
    origin('Soldado', 'Fileira, ordem e batalha: disciplina que fica no corpo.', ['Guerra treinada', 'Luta treinada', 'Fortitude treinada', 'Poder: Combate Defensivo'], 'Insígnia, arma de serviço'),
    origin('Taverneiro', 'Balcão é escola de gente: ouve tudo, sabe de todos.', ['Diplomacia treinada', 'Intuição treinada', 'Jogatina treinada', 'Poder: Torcida'], 'Chaves da adega (talvez)'),
    origin('Trabalhador', 'Carga, obra e diária: força honesta e calo na mão.', ['Atletismo treinada', 'Fortitude treinada', 'Ofício treinada', 'Poder: Fortitude Maior'], 'Ferramentas de trabalho')
  ];

  function power(name, category, prereq, pm, action, summary) {
    return { name: name, category: category, prereq: prereq || '', pm: pm || 0,
      action: action || '', summary: summary };
  }
  var powers = [
    // Combate
    power('Acuidade com Arma', 'combate', '', 0, 'passivo', 'Com armas leves/de esgrima, usa Destreza no ataque e no dano em vez de Força: precisão substitui músculo.'),
    power('Arquearia', 'combate', '', 0, 'passivo', 'Bônus em ataques e dano com armas de distância; o arqueiro dedicado acerta mais e dói mais.'),
    power('Ataque Poderoso', 'combate', 'Força 1+', 1, 'livre (ao atacar)', 'Gaste PM para trocar precisão por dano corpo a corpo naquele golpe: penalidade no ataque, bônus maior no dano.'),
    power('Combate Defensivo', 'combate', '', 0, 'livre', 'Sacrifica parte do ataque para aumentar a Defesa até o próximo turno: lutar recuando sem virar alvo fácil.'),
    power('Combate com Duas Armas', 'combate', 'Destreza 1+', 1, 'livre', 'Gaste PM para atacar com a arma da mão inábil sem a penalidade normal: dois golpes, um custo.'),
    power('Combate com Escudo', 'combate', '', 0, 'passivo', 'O escudo vira arma e muralha: bônus de Defesa e ataques de escudada sem perder a proteção.'),
    power('Desarmar Aprimorado', 'combate', '', 0, 'passivo', 'Bônus em manobras para arrancar a arma da mão do inimigo e não ser desarmado de volta.'),
    power('Derrubar Aprimorado', 'combate', '', 0, 'passivo', 'Bônus para derrubar oponentes e aproveitar o alvo caído.'),
    power('Agarrar Aprimorado', 'combate', '', 0, 'passivo', 'Bônus para agarrar, imobilizar e esmagar; base de lutadores e monstros de tentáculo.'),
    power('Foco em Arma', 'combate', '', 0, 'passivo', 'Uma arma escolhida ganha bônus de ataque nas suas mãos: especialização que se sente em todo golpe.'),
    power('Especialização em Arma', 'combate', 'Foco em Arma', 0, 'passivo', 'A arma do foco também causa dano extra: o par clássico do guerreiro monotemático.'),
    power('Crítico Aprimorado', 'combate', '', 0, 'passivo', 'A margem de ameaça da arma escolhida aumenta: críticos acontecem mais vezes.'),
    power('Tiro Preciso', 'combate', '', 0, 'passivo', 'Atirar em alvo engajado em corpo a corpo sem a penalidade normal de mirar no meio da briga.'),
    power('Tiro Longo', 'combate', '', 0, 'passivo', 'Alcance efetivo maior com armas de distância: penalidades de distância caem.'),
    power('Saque Rápido', 'combate', '', 0, 'livre', 'Saca, guarda e troca armas/itens sem gastar ação: nunca pego de mão vazia.'),
    power('Iniciativa Aprimorada', 'combate', '', 0, 'passivo', 'Bônus em Iniciativa: agir primeiro muda a luta inteira.'),
    power('Reflexos em Combate', 'combate', '', 0, 'passivo', 'Mais ataques de oportunidade/reacções por rodada contra quem baixa a guarda perto de você.'),
    power('Ataque Furtivo Aprimorado', 'combate', 'ataque furtivo', 0, 'passivo', 'O dano furtivo cresce ou funciona em mais situações (varia por classe/livro).'),
    power('Arma Improvisada', 'combate', '', 0, 'passivo', 'Cadeira, garrafa e pedra viram armas de verdade nas suas mãos, sem penalidade de improviso.'),
    power('Quebrar Aprimorado', 'combate', '', 0, 'passivo', 'Bônus para quebrar armas, escudos e objetos do inimigo no meio da luta.'),
    power('Montaria de Combate', 'combate', 'Cavalgar treinada', 0, 'passivo', 'Lutar montado sem penalidades e proteger a montaria de ataques.'),
    power('Investida Poderosa', 'combate', '', 1, 'livre', 'Na investida, gaste PM para dano extra proporcional ao embalo: lança de cavaleiro agradece.'),
    power('Defesa Aprimorada', 'combate', '', 0, 'passivo', 'Bônus permanente de Defesa: simples, chato e salva vidas.'),
    power('Esquiva', 'combate', 'Destreza 1+', 0, 'passivo', 'Bônus de Defesa e Reflexos contra ataques que você percebe: sair da linha do golpe.'),
    power('Bloqueio com Escudo', 'combate', '', 1, 'reação', 'Gaste PM ao ser atingido para reduzir o dano com o escudo.'),
    power('Riposte', 'combate', '', 1, 'reação', 'Quando um inimigo erra você de perto, gaste PM para contra-atacar na hora.'),
    power('Golpe Atordoante', 'combate', '', 2, 'livre (ao acertar)', 'Ao acertar corpo a corpo, gaste PM: o alvo testa Fortitude ou fica atordoado.'),
    power('Finta Aprimorada', 'combate', 'Enganação treinada', 0, 'movimento', 'Engana o inimigo para deixá-lo desprevenido contra seu próximo ataque, mais rápido que o normal.'),
    // Destino (sorte, presença, recursos)
    power('Sortudo', 'destino', '', 1, 'reação', 'Gaste PM para rolar de novo um teste recém-feito e ficar com o melhor resultado (limite por cena).'),
    power('Heroísmo', 'destino', '', 0, 'passivo', 'PM temporários/recuperação quando a situação aperta: o herói sempre tem um fôlego a mais.'),
    power('Torcida', 'destino', '', 0, 'passivo', 'Aliados/plateia empurram você: bônus em testes sociais e de moral quando há quem acredite.'),
    power('Liderança', 'destino', 'Carisma 1+', 0, 'passivo', 'Seguidores, ajudantes ou um parceiro fiel que age sob suas ordens.'),
    power('Parceiro', 'destino', '', 0, 'passivo', 'Um aliado permanente (animal, montaria, ajudante ou autômato) que age com você e evolui com o nível.'),
    power('Riqueza', 'destino', '', 0, 'passivo', 'Recursos, crédito e renda: começa com mais tibares e mantém padrão de vida sem contar moeda.'),
    power('Contatos', 'destino', '', 0, 'passivo', 'Rede de conhecidos: informação, favores e portas abertas nas cidades certas.'),
    power('Fama', 'destino', '', 0, 'passivo', 'Seu nome abre portas (e atrai problemas): bônus social onde sua reputação chegou antes.'),
    power('Sorte dos Hynnes', 'destino', 'hynne ou equivalente', 1, 'reação', 'A sorte racial em forma de poder: rerrolagem nos momentos que importam.'),
    power('Destino Manifesto', 'destino', '', 2, 'reação', 'Gaste PM para transformar uma falha crítica em sucesso narrativo parcial — o destino empurra, mas cobra depois.'),
    power('Presença Aterradora', 'destino', 'Carisma 1+', 1, 'movimento', 'Gaste PM para abalar inimigos próximos só com a presença: Intimidação em área.'),
    power('Comandar', 'destino', '', 1, 'movimento', 'Ordem curta que dá a um aliado bônus/movimento extra na hora certa.'),
    // Magia (metamagia e conjuração)
    power('Magia Acelerada', 'magia', 'conjurar magias', 2, 'livre', 'Lança uma magia como ação de movimento/livre pagando PM extra: duas magias no turno decisivo.'),
    power('Elevar Magia', 'magia', 'conjurar magias', 1, 'livre', 'Gaste PM extra para aumentar a CD da magia: mais difícil resistir.'),
    power('Foco em Magia', 'magia', 'conjurar magias', 0, 'passivo', 'Uma magia escolhida custa menos PM (mínimo 1): sua assinatura fica barata.'),
    power('Magia Ampliada', 'magia', 'conjurar magias', 1, 'livre', 'Área/alvos da magia aumentam pagando PM extra.'),
    power('Magia Potencializada', 'magia', 'conjurar magias', 2, 'livre', 'Dados de dano/cura da magia rendem mais pagando PM extra.'),
    power('Magia Silenciosa', 'magia', 'conjurar magias', 1, 'livre', 'Conjura sem falar: furtividade mágica e saída de mordaça.'),
    power('Magia Sem Gestos', 'magia', 'conjurar magias', 1, 'livre', 'Conjura sem gesticular: amarrado, ainda perigoso.'),
    power('Conjurar em Combate', 'magia', 'conjurar magias', 0, 'passivo', 'Bônus para não perder a magia ao conjurar ameaçado/ferido.'),
    power('Contra-Magia', 'magia', 'Misticismo treinada', 1, 'reação', 'Tenta dissipar a magia inimiga no instante em que ela nasce, gastando PM e testando Misticismo.'),
    power('Foco em Escola', 'magia', 'conjurar magias', 0, 'passivo', 'Magias de uma escola escolhida têm CD maior: especialização arcana/divina.'),
    power('Reserva de Mana', 'magia', '', 0, 'passivo', 'PM máximos aumentam: tanque maior para quem vive de conjurar.'),
    power('Recuperar Mana', 'magia', '', 0, 'passivo', 'Descanso recupera PM extras ou uma vez por dia você recupera parte da reserva.'),
    power('Magia Inata', 'magia', '', 1, 'padrão', 'Uma magia simples que você conjura por PM sem conhecer a lista: herança racial ou dom.'),
    power('Toque Mágico', 'magia', '', 0, 'passivo', 'Magias de toque alcançam melhor/erram menos; mãos que brilham no escuro.'),
    // Gerais (perícia, corpo, mente)
    power('Foco em Perícia', 'geral', '', 0, 'passivo', 'Bônus alto numa perícia escolhida: especialista de verdade naquilo.'),
    power('Treinamento em Perícia', 'geral', '', 0, 'passivo', 'Uma perícia adicional treinada (ou duas, conforme a versão): saber nunca ocupa espaço.'),
    power('Fortitude Maior', 'geral', '', 0, 'passivo', 'Mais PV e bônus em Fortitude: corpo que aguenta veneno, doença e porrada.'),
    power('Vontade de Ferro', 'geral', '', 0, 'passivo', 'Bônus em Vontade e contra medo/encanto: mente que não dobra.'),
    power('Reflexos Rápidos', 'geral', '', 0, 'passivo', 'Bônus em Reflexos e Iniciativa: sair da área antes da explosão fechar.'),
    power('Sentidos Aguçados', 'geral', '', 0, 'passivo', 'Percepção afiada, faro/visão melhorados: emboscada vira aviso.'),
    power('Resistência a Energia', 'geral', '', 0, 'passivo', 'Reduz dano de um tipo de energia escolhido (fogo, frio, eletricidade, ácido, trevas...).'),
    power('Vitalidade', 'geral', '', 0, 'passivo', 'PV extras por nível ou recuperação melhor: fôlego de herói.'),
    power('Atlético', 'geral', '', 0, 'passivo', 'Bônus em Atletismo e testes físicos de corrida, salto e natação.'),
    power('Acrobático', 'geral', '', 0, 'passivo', 'Bônus em Acrobacia: queda, equilíbrio e pirueta sem papelão.'),
    power('Furtivo', 'geral', '', 0, 'passivo', 'Bônus em Furtividade e para se esconder mesmo observado por instantes.'),
    power('Persuasivo', 'geral', '', 0, 'passivo', 'Bônus em Diplomacia/Enganação: lábia treinada.'),
    power('Intimidador', 'geral', '', 0, 'passivo', 'Bônus em Intimidação: tamanho não importa, presença sim.'),
    power('Investigador', 'geral', '', 0, 'passivo', 'Bônus em Investigação/Percepção para pistas: nada passa batido.'),
    power('Sobrevivente', 'geral', '', 0, 'passivo', 'Bônus em Sobrevivência e para resistir a fome, clima e marcha forçada.'),
    power('Medicina de Campo', 'geral', 'Cura treinada', 1, 'padrão', 'Gaste PM e trate ferimentos: recupera PV de um aliado fora de magia.'),
    power('Veneno', 'geral', '', 0, 'passivo', 'Sabe preparar/aplicar venenos sem se envenenar e com efeito melhor.'),
    power('Armadilhas', 'geral', '', 0, 'passivo', 'Monta e desarma armadilhas com bônus; enxerga o fio antes de pisar.'),
    power('Línguas', 'geral', '', 0, 'passivo', 'Fala/lê idiomas extras: diplomacia e ruína antiga agradecem.'),
    power('Artífice', 'geral', 'Ofício treinada', 0, 'passivo', 'Fabrica itens melhores/mais rápido e repara equipamento em campo.'),
    power('Montaria', 'geral', '', 0, 'passivo', 'Cavalgar melhor e bônus montado; a montaria confia em você.'),
    power('Natação / Escalada', 'geral', '', 0, 'passivo', 'Deslocamento de natação ou escalada próprio: o terreno difícil vira atalho.'),
    power('Visão no Escuro', 'geral', '', 0, 'passivo', 'Enxerga no escuro (dom, bênção ou mutação leve).'),
    power('Armadura Natural', 'geral', '', 0, 'passivo', 'Pele/cascas/escamas: bônus de Defesa que não se tira.'),
    power('Ataque Natural', 'geral', '', 0, 'passivo', 'Garras, mordida ou chifres utilizáveis como arma corpo a corpo.'),
    // Tormenta (corrupção — cada um cobra um preço narrativo)
    power('Carapaça', 'tormenta', 'lefou ou exposição à Tormenta', 0, 'passivo', 'Placas quitinosas sob a pele: Defesa natural, aparência impossível de esconder.'),
    power('Garras da Tormenta', 'tormenta', 'lefou ou exposição', 0, 'passivo', 'Garras afiadas como armas naturais, crescendo com o nível.'),
    power('Olhos da Tormenta', 'tormenta', 'lefou ou exposição', 0, 'passivo', 'Olhos extras/estranhos: visão no escuro e percepção do que não devia ser visto.'),
    power('Mente Alienígena', 'tormenta', 'lefou ou exposição', 0, 'passivo', 'A mente tocada resiste a encanto/medo comuns — e pensa de um jeito que assusta os outros.'),
    power('Sangue Ácido', 'tormenta', 'lefou ou exposição', 0, 'passivo', 'Quem fere você de perto se queima com seu sangue corrosivo.'),
    power('Tentáculo', 'tormenta', 'lefou ou exposição', 1, 'livre', 'Um tentáculo brota para agarrar, empurrar ou segurar objetos: mão extra horrível e útil.'),
    power('Asas Membranosas', 'tormenta', 'lefou ou exposição', 1, 'movimento', 'Asas de morcego/inseto permitem planar e, com poderes maiores, voar.'),
    power('Fome da Tormenta', 'tormenta', 'lefou ou exposição', 1, 'livre', 'Ao ferir um inimigo, recupera PM/PV alimentando-se da corrupção — e da própria humanidade.'),
    power('Voz do Vazio', 'tormenta', 'lefou ou exposição', 1, 'padrão', 'Sussurros impossíveis abalam a mente de quem ouve: dano psíquico/medo em área pequena.'),
    power('Forma Aberrante', 'tormenta', 'vários poderes de tormenta', 2, 'movimento', 'Por uma cena, o corpo assume forma monstruosa: força, alcance e terror — e ninguém esquece o que viu.'),
    power('Resistência à Tormenta', 'tormenta', '', 0, 'passivo', 'Resiste melhor a efeitos da Tormenta e à corrupção: o preço sobe mais devagar.'),
    power('Sentir a Tormenta', 'tormenta', '', 0, 'passivo', 'Sente áreas/criaturas da Tormenta próximas como um zumbido nos dentes.')
  ];

  var SPELL_PM = { 1: 1, 2: 3, 3: 6, 4: 10, 5: 15 };
  function spell(name, circle, type, school, action, range, duration, summary, enh) {
    return { name: name, circle: circle, type: type, school: school,
      pm: SPELL_PM[circle], action: action, range: range, duration: duration,
      summary: summary,
      enhancements: enh && enh.length ? enh : [
        '+2 PM: efeito mais forte (mais dano/cura, CD maior ou duração estendida, conforme a magia).',
        '+5 PM: versão maior — mais alvos, área maior ou efeito adicional da mesma escola.'] };
  }
  var spells = [
    // 1º círculo
    spell('Armadura Arcana', 1, 'arcana', 'abjuração', 'padrão', 'pessoal', 'cena/horas', 'Campo de força invisível soma bônus na Defesa sem pesar nem atrapalhar gestos: a “armadura” de quem não usa armadura.', ['+2 PM: bônus de Defesa maior.', '+5 PM: dura o dia inteiro e protege também contra ataques incorpóreos.']),
    spell('Mísseis Mágicos', 1, 'arcana', 'evocação', 'padrão', 'médio', 'instantânea', 'Projéteis de energia pura que acertam sem teste de ataque, divididos entre alvos visíveis. Dano pequeno, certeza absoluta.', ['+2 PM: projéteis adicionais.', '+5 PM: cada projétil causa dano extra e ignora cobertura.']),
    spell('Sono', 1, 'arcana', 'encantamento', 'padrão', 'médio', 'minutos', 'Ondas de sonolência derrubam criaturas fracas em sono mágico (Vontade nega); acordam com dano ou sacudida.', ['+2 PM: afeta criaturas mais fortes/mais alvos.', '+5 PM: sono profundo, difícil de acordar sem magia.']),
    spell('Toque Chocante', 1, 'arcana', 'evocação', 'padrão', 'toque', 'instantânea', 'Descarga elétrica pela mão: dano de eletricidade, com bônus contra quem veste metal.', ['+2 PM: dano maior.', '+5 PM: a descarga salta para um segundo alvo próximo.']),
    spell('Escudo Arcano', 1, 'arcana', 'abjuração', 'reação', 'pessoal', 'rodada/cena curta', 'Barreira invisível que sobe num piscar: bônus de Defesa e bloqueia mísseis mágicos.', ['+2 PM: dura a cena inteira.', '+5 PM: protege também um aliado adjacente.']),
    spell('Luz', 1, 'arcana/divina', 'evocação', 'padrão', 'toque', 'horas', 'Um objeto brilha como tocha sem fogo nem fumaça.', ['+1 PM: luz forte como luz do dia numa área maior.', '+3 PM: a luz fere/afasta mortos-vivos fracos.']),
    spell('Detectar Magia', 1, 'arcana/divina', 'adivinhação', 'padrão', 'cone curto', 'concentração', 'Sente auras mágicas e, concentrando, a escola e a força aproximada de cada uma.', ['+2 PM: identifica propriedades de um item mágico.', '+5 PM: enxerga através de ilusões fracas enquanto concentra.']),
    spell('Ilusão Menor', 1, 'arcana', 'ilusão', 'padrão', 'curto', 'concentração', 'Imagem/som simples que engana os sentidos até alguém interagir e testar Vontade.', ['+2 PM: imagem com som, cheiro e movimento convincentes.', '+5 PM: ilusão persiste sem concentração por minutos.']),
    spell('Enfeitiçar Pessoa', 1, 'arcana/divina', 'encantamento', 'padrão', 'curto', 'horas', 'O alvo passa a tratar você como amigo confiável (Vontade nega); não vira escravo, mas ouve com carinho.', ['+2 PM: afeta criatura não humanoide ou dura um dia.', '+5 PM: vários alvos de uma vez.']),
    spell('Queda Suave', 1, 'arcana', 'transmutação', 'reação', 'curto', 'até pousar', 'A queda vira descida de pena: ninguém se espatifa enquanto houver PM.', ['+1 PM: vários alvos.', '+3 PM: também permite planar para o lado, controlando o pouso.']),
    spell('Alarme', 1, 'arcana/divina', 'abjuração', 'padrão', 'área pequena', 'horas', 'Vigia mágica que avisa (som ou aviso mental) quando algo entra na área protegida.', ['+2 PM: dura a noite toda e distingue aliados.', '+5 PM: além de avisar, tranca portas/janelas da área.']),
    spell('Arma Mágica', 1, 'arcana/divina', 'transmutação', 'padrão', 'toque', 'cena', 'A arma ganha bônus mágico de ataque e dano e conta como mágica contra resistências.', ['+2 PM: bônus maior.', '+5 PM: a arma ganha um efeito elemental (fogo, gelo, raio).']),
    spell('Curar Ferimentos', 1, 'divina', 'evocação', 'padrão', 'toque', 'instantânea', 'Energia positiva fecha feridas e devolve PV; contra mortos-vivos, queima.', ['+2 PM: cura maior.', '+5 PM: cura em área pequena ao redor do conjurador.']),
    spell('Bênção', 1, 'divina', 'encantamento', 'padrão', 'área (aliados)', 'cena', 'Aliados ganham bônus em ataques e resistência contra medo: a fé empurrando a fileira.', ['+2 PM: bônus maior.', '+5 PM: também concede PV temporários.']),
    spell('Comando', 1, 'divina', 'encantamento', 'padrão', 'curto', '1 rodada', 'Uma palavra de ordem — pare, caia, fuja, aproxime-se — que o alvo obedece por instantes (Vontade nega).', ['+2 PM: dura mais rodadas.', '+5 PM: vários alvos ouvem a mesma ordem.']),
    spell('Detectar Ameaças', 1, 'divina', 'adivinhação', 'padrão', 'pessoal', 'cena', 'Sente intenção hostil e perigo iminente por perto: bônus de Percepção/Iniciativa e aviso de emboscada.', ['+2 PM: aponta a direção da maior ameaça.', '+5 PM: revela armadilhas e venenos próximos também.']),
    spell('Proteção contra o Mal', 1, 'divina', 'abjuração', 'padrão', 'toque', 'cena', 'Bônus de Defesa/resistência contra criaturas malignas e bloqueio contra possessão/controle.', ['+2 PM: protege o grupo todo próximo.', '+5 PM: criaturas malignas fracas nem conseguem tocar o alvo.']),
    spell('Santuário', 1, 'divina', 'abjuração', 'padrão', 'toque', 'cena', 'Quem tenta atacar o protegido precisa vencer a fé dele (Vontade) ou escolher outro alvo; atacar quebra o efeito.', ['+2 PM: CD maior.', '+5 PM: o protegido pode curar/ajudar sem quebrar o santuário.']),
    spell('Criar Água / Comida', 1, 'divina', 'conjuração', 'padrão', 'curto', 'instantânea', 'Água limpa ou refeição simples do nada: sobrevivência garantida onde não há nada.', ['+1 PM: quantidade para o grupo inteiro por um dia.', '+3 PM: banquete que também recupera fadiga.']),
    spell('Falar com Animais', 1, 'divina', 'adivinhação', 'padrão', 'pessoal', 'cena', 'Conversa com feras na “língua” delas: pedidos simples, respostas honestas e limitadas.', ['+2 PM: também com plantas.', '+5 PM: animais prestam ajuda ativa (vigiar, guiar).']),
    spell('Emaranhar', 1, 'divina', 'transmutação', 'padrão', 'médio (área)', 'cena', 'Plantas crescem e seguram quem está na área (Reflexos/Fortitude): campo vira armadilha verde.', ['+2 PM: área maior e plantas com espinhos (dano).', '+5 PM: cipós perseguem quem escapa.']),
    spell('Névoa', 1, 'arcana/divina', 'conjuração', 'padrão', 'médio (área)', 'cena', 'Banco de névoa que bloqueia visão: fuga, emboscada e cobertura instantâneas.', ['+2 PM: área maior.', '+5 PM: névoa sólida/venenosa conforme a versão.']),
    spell('Mãos Flamejantes', 1, 'arcana', 'evocação', 'padrão', 'cone curto', 'instantânea', 'Leque de chamas das mãos: dano de fogo em cone, Reflexos reduz à metade.', ['+2 PM: dano maior.', '+5 PM: cone maior e incendeia o que for inflamável.']),
    spell('Raio de Gelo', 1, 'arcana', 'evocação', 'padrão', 'médio', 'instantânea', 'Raio frio de toque à distância: dano de frio e lentidão breve no alvo.', ['+2 PM: dano maior e lentidão mais forte.', '+5 PM: vários raios.']),
    spell('Medo Menor / Causar Medo', 1, 'arcana/divina', 'necromancia', 'padrão', 'curto', 'rodadas', 'Terror súbito: o alvo foge ou fica abalado (Vontade nega/reduz).', ['+2 PM: vários alvos.', '+5 PM: medo que paralisa em vez de fazer fugir.']),
    spell('Disfarce Ilusório', 1, 'arcana', 'ilusão', 'padrão', 'pessoal', 'horas', 'Aparência muda (rosto, roupa, raça aparente); toque e interação podem revelar (Vontade).', ['+2 PM: voz e cheiro combinam com o disfarce.', '+5 PM: disfarce para o grupo inteiro.']),
    spell('Salto / Patas de Aranha (menor)', 1, 'arcana/divina', 'transmutação', 'padrão', 'toque', 'cena', 'Mobilidade sobrenatural curta: saltos enormes ou escalar paredes como inseto, conforme a versão.', ['+2 PM: dura mais e vale para aliados.', '+5 PM: também anda no teto/água por instantes.']),
    // 2º círculo
    spell('Invisibilidade', 2, 'arcana', 'ilusão', 'padrão', 'toque', 'cena/minutos', 'O alvo some da vista até atacar ou conjurar algo ofensivo: infiltração e fuga perfeitas.', ['+3 PM: não quebra ao atacar (invisibilidade maior, curta).', '+6 PM: grupo inteiro invisível.']),
    spell('Teia', 2, 'arcana', 'conjuração', 'padrão', 'médio (área)', 'cena', 'Teias pegajosas enchem a área: quem falha em Reflexos fica preso e precisa de força/fogo para sair.', ['+3 PM: área maior.', '+6 PM: teias venenosas/incendiáveis controladas.']),
    spell('Força do Touro', 2, 'arcana/divina', 'transmutação', 'padrão', 'toque', 'cena', 'Força aumenta temporariamente: dano, carga e manobras sobem juntos.', ['+3 PM: bônus maior ou vários alvos.', '+6 PM: também aumenta tamanho/alcance.']),
    spell('Agilidade do Gato', 2, 'arcana/divina', 'transmutação', 'padrão', 'toque', 'cena', 'Destreza aumenta: Defesa, Reflexos, furtividade e pontaria agradecem.', ['+3 PM: bônus maior.', '+6 PM: também concede deslocamento extra.']),
    spell('Sabedoria da Coruja / Astúcia da Raposa', 2, 'arcana/divina', 'transmutação', 'padrão', 'toque', 'cena', 'Sabedoria ou Inteligência aumentam: CD de magia, perícias e resistência mental sobem.', ['+3 PM: bônus maior.', '+6 PM: os dois atributos de uma vez.']),
    spell('Vigor do Urso', 2, 'arcana/divina', 'transmutação', 'padrão', 'toque', 'cena', 'Constituição aumenta: PV temporários e Fortitude mais firmes enquanto dura.', ['+3 PM: bônus maior.', '+6 PM: também redução de dano leve.']),
    spell('Esplendor da Águia', 2, 'arcana/divina', 'transmutação', 'padrão', 'toque', 'cena', 'Carisma aumenta: presença, CD social e magias de bardo/paladino mais fortes.', ['+3 PM: bônus maior.', '+6 PM: aura de comando para aliados próximos.']),
    spell('Pele de Pedra (menor) / Pele de Árvore', 2, 'arcana/divina', 'transmutação', 'padrão', 'toque', 'cena', 'A pele endurece como casca/pedra: Defesa natural ou redução de dano por uma cena.', ['+3 PM: proteção maior.', '+6 PM: redução contra qualquer dano físico.']),
    spell('Arma Espiritual', 2, 'divina', 'evocação', 'padrão', 'médio', 'cena', 'Uma arma de energia luta sozinha ao seu comando, atacando com sua fé em vez de sua mão.', ['+3 PM: dano maior.', '+6 PM: duas armas espirituais.']),
    spell('Restauração Menor', 2, 'divina', 'abjuração', 'padrão', 'toque', 'instantânea', 'Remove fadiga, dano de atributo leve e condições menores: o corpo volta ao normal.', ['+3 PM: remove veneno/doença comum.', '+6 PM: restauração completa de atributo.']),
    spell('Silêncio', 2, 'divina/arcana', 'ilusão', 'padrão', 'médio (área)', 'cena', 'Bolha onde nenhum som entra ou sai: conjurador inimigo cala, infiltração fica muda.', ['+3 PM: área maior/móvel com o alvo.', '+6 PM: também bloqueia comunicação telepática.']),
    spell('Escuridão', 2, 'arcana/divina', 'evocação', 'padrão', 'curto (área)', 'cena', 'Trevas mágicas que nem tocha atravessa: quem não enxerga no escuro luta às cegas.', ['+3 PM: área maior.', '+6 PM: escuridão que também fere com frio/trevas.']),
    spell('Ver o Invisível', 2, 'arcana/divina', 'adivinhação', 'padrão', 'pessoal', 'cena', 'Enxerga criaturas/objetos invisíveis e etéreos como se estivessem à vista.', ['+3 PM: também enxerga através de ilusões simples.', '+6 PM: concede a aliados próximos.']),
    spell('Levitação', 2, 'arcana', 'transmutação', 'padrão', 'curto', 'cena', 'Sobe e desce no ar sob comando, sem voo horizontal de verdade: poço e muralha viram detalhe.', ['+3 PM: vários alvos/objetos pesados.', '+6 PM: voo lento completo por uma cena.']),
    spell('Flecha Ácida', 2, 'arcana', 'conjuração', 'padrão', 'médio', 'rodadas', 'Projétil de ácido que continua queimando por rodadas: dano inicial + dano contínuo.', ['+3 PM: dano/rodadas maiores.', '+6 PM: respinga em alvos adjacentes.']),
    spell('Rajada de Vento', 2, 'arcana/divina', 'evocação', 'padrão', 'linha média', 'instantânea', 'Vento brutal em linha: dano e empurrão, apaga chamas e derruba voadores pequenos.', ['+3 PM: dano/empurrão maiores.', '+6 PM: tornado curto que prende alvos.']),
    spell('Curar Ferimentos Moderado', 2, 'divina', 'evocação', 'padrão', 'toque', 'instantânea', 'Versão forte da cura de toque: mais PV de volta, mesmo gesto.', ['+3 PM: cura maior.', '+6 PM: cura à distância curta.']),
    spell('Imobilizar Pessoa', 2, 'arcana/divina', 'encantamento', 'padrão', 'médio', 'cena', 'O alvo paralisa, consciente e indefeso (Vontade nega e repete): captura sem matar.', ['+3 PM: vários alvos.', '+6 PM: imobiliza qualquer criatura.']),
    spell('Imagem Espelhada', 2, 'arcana', 'ilusão', 'padrão', 'pessoal', 'cena', 'Cópias ilusórias suas confundem ataques: o inimigo acerta o reflexo, não você.', ['+3 PM: mais cópias.', '+6 PM: cópias também “atacam” para distrair (finta automática).']),
    spell('Nublar / Deslocamento Menor', 2, 'arcana', 'ilusão', 'padrão', 'pessoal', 'cena', 'Seu contorno borra/desloca: ataques contra você têm chance de errar mesmo acertando.', ['+3 PM: chance de erro maior.', '+6 PM: vale para um aliado também.']),
    spell('Convocar Monstro I–II', 2, 'arcana/divina', 'conjuração', 'padrão', 'curto', 'cena', 'Uma criatura conjurada luta por você por uma cena; círculo maior, monstro maior.', ['+3 PM: criatura mais forte ou duas fracas.', '+6 PM: a criatura fica até o fim da cena longa/dia.']),
    spell('Proteção contra Energia (menor)', 2, 'arcana/divina', 'abjuração', 'padrão', 'toque', 'cena', 'Resistência a um tipo de energia: fogo de dragão vira queimadura suportável.', ['+3 PM: resistência maior.', '+6 PM: dois tipos de energia.']),
    // 3º círculo
    spell('Bola de Fogo', 3, 'arcana', 'evocação', 'padrão', 'longo (área)', 'instantânea', 'Explosão de chamas em esfera: dano de fogo alto em área, Reflexos reduz à metade. O clássico que resolve sala cheia.', ['+4 PM: dano maior.', '+8 PM: área maior e chamas persistentes.']),
    spell('Relâmpago', 3, 'arcana', 'evocação', 'padrão', 'linha longa', 'instantânea', 'Linha de eletricidade que atravessa fileiras: dano alto, Reflexos reduz. Posição do conjurador é tudo.', ['+4 PM: dano maior.', '+8 PM: o relâmpago salta entre alvos (corrente).']),
    spell('Voo', 3, 'arcana/divina', 'transmutação', 'padrão', 'toque', 'minutos', 'O alvo voa de verdade por minutos: muralha, abismo e corpo a corpo viram problema dos outros.', ['+4 PM: voo mais rápido/longo.', '+8 PM: grupo inteiro voando.']),
    spell('Dissipar Magia', 3, 'arcana/divina', 'abjuração', 'padrão', 'médio', 'instantânea', 'Encerra efeitos mágicos em andamento com teste de Misticismo contra a força do efeito.', ['+4 PM: dissipa vários efeitos/área.', '+8 PM: também suprime item mágico temporariamente.']),
    spell('Curar Ferimentos Maior', 3, 'divina', 'evocação', 'padrão', 'toque', 'instantânea', 'Cura pesada para tirar aliado da beira da morte e ainda sobrar fôlego.', ['+4 PM: cura maior.', '+8 PM: cura em massa ao redor.']),
    spell('Luz do Dia', 3, 'arcana/divina', 'evocação', 'padrão', 'curto (área)', 'cena/horas', 'Luz solar mágica: dissipa escuridão e incomoda criaturas das trevas.', ['+4 PM: área/duração maiores.', '+8 PM: fere mortos-vivos e demônios na área.']),
    spell('Velocidade', 3, 'arcana', 'transmutação', 'padrão', 'curto (aliados)', 'cena', 'Aliados acelerados: ataque extra, deslocamento e Reflexos melhores. A magia de suporte mais amada do jogo.', ['+4 PM: mais aliados.', '+8 PM: também ação de movimento extra.']),
    spell('Lentidão', 3, 'arcana', 'transmutação', 'padrão', 'médio (área)', 'cena', 'Inimigos em câmera lenta: menos ações, Defesa e Reflexos piores (Vontade nega).', ['+4 PM: área/alvos maiores.', '+8 PM: lentidão que também cansa (fadiga).']),
    spell('Proteção contra Energia', 3, 'arcana/divina', 'abjuração', 'padrão', 'toque', 'cena/horas', 'Resistência forte a um elemento: atravessar lava fria vira plano, não suicídio.', ['+4 PM: imunidade breve ao elemento.', '+8 PM: grupo inteiro protegido.']),
    spell('Remover Doença / Veneno', 3, 'divina', 'abjuração', 'padrão', 'toque', 'instantânea', 'Cura doença ou neutraliza veneno no corpo do alvo, mesmo os sobrenaturais fracos.', ['+4 PM: também remove maldição menor.', '+8 PM: área de purificação.']),
    spell('Falar com os Mortos', 3, 'divina', 'necromancia', 'padrão', 'toque (cadáver)', 'minutos', 'O cadáver responde perguntas com o que sabia em vida: investigação pós-morte.', ['+4 PM: mais perguntas/respostas claras.', '+8 PM: também vê os últimos momentos do morto.']),
    spell('Animar Mortos', 3, 'arcana/divina', 'necromancia', 'padrão', 'curto', 'permanente (controlado)', 'Esqueletos/zumbis sob seu comando a partir de cadáveres: exército barato e moralmente caro.', ['+4 PM: mortos-vivos mais fortes/mais numerosos.', '+8 PM: um morto-vivo especial com habilidades.']),
    spell('Forma Gasosa', 3, 'arcana', 'transmutação', 'padrão', 'toque', 'cena', 'Vira névoa consciente: passa por frestas, imune a quase tudo físico, mas não ataca nem conjura bem.', ['+4 PM: vários alvos.', '+8 PM: mantém parte do equipamento/ataques.']),
    spell('Piscar / Deslocamento', 3, 'arcana', 'transmutação', 'padrão', 'pessoal', 'cena', 'Você oscila entre planos: ataques contra você erram com frequência, e você atravessa obstáculos por instantes.', ['+4 PM: chance de erro maior.', '+8 PM: teleporte curto por rodada incluído.']),
    spell('Sugestão', 3, 'arcana/divina', 'encantamento', 'padrão', 'curto', 'horas', 'Uma sugestão razoável plantada na mente vira curso de ação (Vontade nega).', ['+4 PM: sugestão em massa.', '+8 PM: duração de dias.']),
    spell('Medo', 3, 'arcana/divina', 'necromancia', 'padrão', 'cone médio', 'rodadas', 'Terror em cone: quem falha foge em pânico; quem passa fica abalado.', ['+4 PM: área/CD maiores.', '+8 PM: medo que paralisa os fracos.']),
    spell('Muralha de Vento / Gelo (menor)', 3, 'arcana/divina', 'evocação', 'padrão', 'médio', 'cena', 'Parede elemental que bloqueia passagem/projéteis e fere quem força a travessia.', ['+4 PM: muralha maior/mais forte.', '+8 PM: muralha moldável em círculo/prisão.']),
    spell('Respirar na Água', 3, 'arcana/divina', 'transmutação', 'padrão', 'toque', 'horas', 'Respira sob a água como se fosse ar: o fundo do mar vira estrada.', ['+2 PM: grupo inteiro.', '+5 PM: também natação e visão subaquática perfeitas.']),
    spell('Clarividência', 3, 'arcana/divina', 'adivinhação', 'padrão', 'longo/distante', 'concentração', 'Sensor invisível vê e ouve um lugar distante conhecido: espionagem sem corpo.', ['+4 PM: também lê pensamentos superficiais no local.', '+8 PM: vários sensores.']),
    // 4º círculo
    spell('Muralha de Fogo', 4, 'arcana/divina', 'evocação', 'padrão', 'médio', 'concentração/cena', 'Parede de chamas que queima quem atravessa e irradia calor de um lado: divide o campo de batalha.', ['+5 PM: muralha maior/dano maior.', '+9 PM: anel de fogo ao redor de uma área.']),
    spell('Tentáculos Negros', 4, 'arcana', 'conjuração', 'padrão', 'médio (área)', 'cena', 'Tentáculos brotam do chão agarrando e esmagando tudo na área: controle de campo brutal.', ['+5 PM: área/dano maiores.', '+9 PM: tentáculos também drenam PM.']),
    spell('Polimorfia', 4, 'arcana', 'transmutação', 'padrão', 'toque', 'cena', 'Transforma o alvo em outra criatura (forma, sentidos e ataques dela); em inimigo, é remoção com Vontade/Fortitude.', ['+5 PM: formas maiores/mais fortes.', '+9 PM: polimorfia em massa ou permanente menor.']),
    spell('Invisibilidade Maior', 4, 'arcana', 'ilusão', 'padrão', 'toque', 'cena', 'Invisível mesmo atacando e conjurando: o pesadelo de qualquer guarda.', ['+5 PM: vários alvos.', '+9 PM: também indetectável por magia comum.']),
    spell('Porta Dimensional', 4, 'arcana', 'conjuração', 'padrão', 'pessoal/toque', 'instantânea', 'Teleporte curto para lugar visível/conhecido, levando aliados tocados: fuga e reposição instantâneas.', ['+5 PM: distância maior/mais aliados.', '+9 PM: teleporte em massa para lugar conhecido.']),
    spell('Confusão', 4, 'arcana/divina', 'encantamento', 'padrão', 'médio (área)', 'cena', 'Mentes embaralhadas: alvos agem ao acaso — atacam aliados, fogem, ficam parados (Vontade nega).', ['+5 PM: área maior.', '+9 PM: confusão que também apaga memória recente.']),
    spell('Tempestade de Gelo', 4, 'arcana/divina', 'evocação', 'padrão', 'longo (área)', 'instantânea/cena', 'Granizo brutal em área: dano de frio/contusão e terreno difícil de gelo.', ['+5 PM: dano/área maiores.', '+9 PM: tempestade persistente por rodadas.']),
    spell('Curar Ferimentos em Massa', 4, 'divina', 'evocação', 'padrão', 'área (aliados)', 'instantânea', 'Onda de cura que levanta o grupo inteiro de uma vez.', ['+5 PM: cura maior.', '+9 PM: também remove condições.']),
    spell('Restauração', 4, 'divina', 'abjuração', 'padrão', 'toque', 'instantânea', 'Restaura atributos drenados, níveis negativos e condições graves.', ['+5 PM: restauração maior (quase tudo).', '+9 PM: área de restauração.']),
    spell('Banimento', 4, 'arcana/divina', 'abjuração', 'padrão', 'médio', 'instantânea', 'Expulsa criatura extraplanar/demônio para o plano de origem (Vontade nega).', ['+5 PM: vários alvos.', '+9 PM: banimento permanente com selo.']),
    spell('Dominar Pessoa', 4, 'arcana/divina', 'encantamento', 'padrão', 'médio', 'dias', 'Controle mental direto: ordens complexas por dias (Vontade nega e repete contra ordens suicidas).', ['+5 PM: domina qualquer criatura.', '+9 PM: vários dominados.']),
    spell('Muralha de Pedra', 4, 'arcana/divina', 'conjuração', 'padrão', 'médio', 'permanente', 'Parede de pedra moldada à vontade: fortificação, ponte ou prisão instantânea.', ['+5 PM: muralha maior/mais grossa.', '+9 PM: estrutura completa (torre, cúpula).']),
    spell('Assassino Fantasmagórico', 4, 'arcana', 'ilusão', 'padrão', 'médio', 'instantânea', 'O pior medo do alvo ganha forma só para ele: dano psíquico pesado ou morte pelo terror (Vontade/Fortitude).', ['+5 PM: vários alvos.', '+9 PM: o medo persegue por rodadas.']),
    spell('Enervação / Drenar Vida', 4, 'arcana/divina', 'necromancia', 'padrão', 'médio', 'instantânea', 'Raio de energia negativa drena níveis/vitalidade e alimenta o conjurador.', ['+5 PM: dreno maior.', '+9 PM: dreno em área.']),
    spell('Movimentação Livre', 4, 'arcana/divina', 'abjuração', 'padrão', 'toque', 'cena', 'Nada segura o alvo: teia, agarrão, paralisia e terreno difícil simplesmente não funcionam.', ['+5 PM: grupo inteiro.', '+9 PM: também ignora lentidão temporal menor.']),
    // 5º círculo
    spell('Teletransporte', 5, 'arcana', 'conjuração', 'padrão', 'distante', 'instantânea', 'Some daqui e aparece num lugar conhecido, com o grupo: distância deixa de existir (com risco se o destino é vago).', ['+6 PM: destino menos conhecido/sem erro.', '+10 PM: teleporte em massa/portal temporário.']),
    spell('Desejo', 5, 'arcana', 'universal', 'padrão', 'variável', 'variável', 'A magia que reescreve a realidade dentro de limites — e cobra preço, interpretação literal ou consequência fora deles.', ['Aprimoramento: desejos maiores custam PM e/ou componentes raros, a critério do mestre.']),
    spell('Ressurreição', 5, 'divina', 'necromancia', 'ritual longo', 'toque (morto)', 'instantânea', 'Traz um morto de volta à vida, a custo alto de componentes e com a alma disposta a voltar.', ['+6 PM: corpo nem precisa estar inteiro.', '+10 PM: ressurreição em massa de heróis caídos.']),
    spell('Milagre', 5, 'divina', 'universal', 'padrão', 'variável', 'variável', 'Pede intervenção direta da divindade: efeito equivalente a desejo, filtrado pela fé e pelos desígnios do deus.', ['Aprimoramento: milagres maiores dependem da divindade e do sacrifício oferecido.']),
    spell('Palavra de Poder: Matar', 5, 'arcana/divina', 'encantamento', 'padrão', 'curto', 'instantânea', 'Uma palavra que apaga a vida de quem está fraco demais para resistir; fortes sofrem dano/efeito menor.', ['+6 PM: limiar de PV maior.', '+10 PM: palavra em massa.']),
    spell('Chuva de Meteoros', 5, 'arcana', 'evocação', 'padrão', 'longo (áreas)', 'instantânea', 'Esferas de fogo caem do céu em várias explosões: artilharia apocalíptica.', ['+6 PM: mais meteoros.', '+10 PM: área de cidade/batalha inteira.']),
    spell('Parar o Tempo', 5, 'arcana', 'transmutação', 'padrão', 'pessoal', 'rodadas subjetivas', 'O tempo congela para todos menos você por algumas rodadas: prepare, fuja ou posicione o fim da luta.', ['+6 PM: mais rodadas subjetivas.', '+10 PM: leva um aliado junto no tempo parado.']),
    spell('Forma de Dragão / Metamorfose Maior', 5, 'arcana/divina', 'transmutação', 'padrão', 'pessoal/toque', 'cena', 'Assume forma de criatura poderosa (dragão, gigante, elemental maior) com ataques e sopro dela.', ['+6 PM: forma maior/mais forte.', '+10 PM: forma lendária com habilidades especiais.']),
    spell('Implosão / Desintegrar', 5, 'arcana/divina', 'transmutação', 'padrão', 'médio', 'instantânea', 'O alvo é desfeito em pó (Fortitude reduz a dano pesado): parede, porta e monstro viram cinza.', ['+6 PM: vários alvos/objetos enormes.', '+10 PM: desintegra área/estrutura.']),
    spell('Dominação em Massa / Exército', 5, 'arcana/divina', 'encantamento', 'padrão', 'área grande', 'dias', 'Controle ou lealdade de multidões: a magia que decide guerras sem espada.', ['+6 PM: área/duração maiores.', '+10 PM: exército inteiro sob comando.']),
    spell('Tempestade da Vingança', 5, 'divina', 'evocação', 'padrão', 'área enorme', 'cena', 'Céu desaba em raios, granizo, chuva ácida e vento: o campo de batalha inteiro sofre.', ['+6 PM: dano/duração maiores.', '+10 PM: tempestade sobre uma cidade.']),
    spell('Aprisionamento', 5, 'arcana', 'abjuração', 'ritual', 'toque', 'permanente', 'Sela uma criatura poderosa numa prisão extradimensional/gema: o fim de vilões que não morrem.', ['+6 PM: prisão mais difícil de quebrar.', '+10 PM: aprisiona também o nome/memória do alvo.']),
    spell('Cura Completa', 5, 'divina', 'evocação', 'padrão', 'toque', 'instantânea', 'Restaura todos os PV e remove quase todas as condições: o aliado volta como se nada tivesse acontecido.', ['+6 PM: cura completa em massa.', '+10 PM: também restaura PM do alvo.']),
    spell('Portal', 5, 'arcana/divina', 'conjuração', 'padrão', 'distante/planar', 'cena', 'Porta estável para outro lugar ou plano: invasão, fuga ou comércio impossível viram rotina.', ['+6 PM: portal maior/duradouro.', '+10 PM: portal permanente com chave.'])
  ];

  function item(name, kind, price, summary, damage, crit, defense, penalty) {
    return { name: name, kind: kind, price: price, summary: summary,
      damage: damage || '', crit: crit || '', defense: defense || '',
      penalty: penalty || '' };
  }
  var items = [
    // Armas simples
    item('Adaga', 'arma simples leve', 'T$ 2', 'Leve, escondível e arremessável: todo mundo carrega uma.', '1d4', '19/x2'),
    item('Clava', 'arma simples leve', 'T$ 0', 'Pedaço de madeira pesado: a arma de quem não tem arma.', '1d6', '20/x2'),
    item('Faca', 'arma simples leve', 'T$ 1', 'Ferramenta e arma de emergência.', '1d4', '19/x2'),
    item('Machadinha', 'arma simples leve', 'T$ 6', 'Machado curto, também arremessável.', '1d6', '20/x3'),
    item('Porrete / Bordão', 'arma simples', 'T$ 0', 'Cajado de viagem que vira arma nas duas mãos.', '1d6', '20/x2'),
    item('Cajado', 'arma simples', 'T$ 0', 'Foco de conjurador e bordão de defesa.', '1d6', '20/x2'),
    item('Lança', 'arma simples', 'T$ 2', 'Alcance, arremesso e parede de pontas contra carga.', '1d8', '20/x3'),
    item('Azagaia', 'arma simples de arremesso', 'T$ 1', 'Lança leve feita para voar.', '1d6', '20/x2'),
    item('Funda', 'arma simples de distância', 'T$ 0', 'Pedra girada com técnica: barata e surpreendentemente letal.', '1d4', '20/x2'),
    item('Besta leve', 'arma simples de distância', 'T$ 35', 'Virote com força de máquina; recarrega com ação de movimento.', '1d8', '19/x2'),
    item('Besta pesada', 'arma simples de distância', 'T$ 50', 'Mais dano, recarga lenta: um tiro que conta.', '1d12', '19/x2'),
    item('Arco curto', 'arma marcial de distância', 'T$ 30', 'Arco de caça e de cavaleiro: alcance médio, duas mãos.', '1d6', '20/x3'),
    // Armas marciais
    item('Espada curta', 'arma marcial leve', 'T$ 10', 'Lâmina de legionário e ladino: rápida e precisa.', '1d6', '19/x2'),
    item('Espada longa', 'arma marcial', 'T$ 15', 'A clássica do cavaleiro: equilíbrio entre dano e crítico.', '1d8', '19/x2'),
    item('Espada bastarda', 'arma marcial', 'T$ 35', 'Uma ou duas mãos: versatilidade com peso.', '1d10', '19/x2'),
    item('Espada grande (montante)', 'arma marcial de duas mãos', 'T$ 50', 'Lâmina enorme para golpes que partem fileira.', '2d6', '19/x2'),
    item('Machado de batalha', 'arma marcial', 'T$ 10', 'Pesado e brutal: crítico que encerra conversa.', '1d8', '20/x3'),
    item('Machado grande', 'arma marcial de duas mãos', 'T$ 20', 'Dois gumes, um destino: dano alto, crítico devastador.', '1d12', '20/x3'),
    item('Martelo de guerra', 'arma marcial', 'T$ 12', 'Contusão que amassa armadura e osso.', '1d8', '20/x3'),
    item('Maça', 'arma marcial', 'T$ 8', 'Clava de metal de clérigo e guarda.', '1d8', '20/x2'),
    item('Mangual', 'arma marcial', 'T$ 8', 'Corrente e peso: difícil de bloquear, ótimo para desarmar.', '1d8', '20/x2'),
    item('Alabarda', 'arma marcial de haste', 'T$ 10', 'Machado, lança e gancho numa haste longa: alcance e versatilidade.', '1d10', '20/x3'),
    item('Lança montada (lança de justa)', 'arma marcial', 'T$ 10', 'Na carga a cavalo, dano multiplicado: o terror da infantaria.', '1d8', '20/x3'),
    item('Arco longo', 'arma marcial de distância', 'T$ 75', 'Alcance longo e dano sério; exige força e treino.', '1d8', '20/x3'),
    item('Arco composto', 'arma marcial de distância', 'T$ 100', 'Arco reforçado que soma Força ao dano das flechas.', '1d8', '20/x3'),
    item('Rapieira', 'arma marcial leve', 'T$ 20', 'Esgrima fina: crítico frequente, dano por precisão.', '1d6', '18/x2'),
    item('Cimitarra', 'arma marcial leve', 'T$ 15', 'Lâmina curva de cortes rápidos, favorita de bucaneiros.', '1d6', '18/x2'),
    item('Tridente', 'arma marcial', 'T$ 15', 'Arma de pescador e gladiador, arremessável.', '1d8', '20/x2'),
    item('Chicote', 'arma marcial leve', 'T$ 1', 'Alcance, desarme e derrubada; dano baixo, controle alto.', '1d3', '20/x2'),
    item('Rede', 'arma marcial de arremesso', 'T$ 20', 'Prende o alvo em vez de ferir: captura e controle.', '—', '—'),
    // Armas exóticas / de fogo
    item('Katana', 'arma exótica', 'T$ 100', 'Lâmina de Tamu-ra: corte e crítico refinados, tradição incluída.', '1d10', '19/x2'),
    item('Espada de duas lâminas', 'arma exótica dupla', 'T$ 100', 'Uma lâmina em cada ponta: estilo e dois ataques.', '1d8/1d8', '19/x2'),
    item('Machado duplo orc', 'arma exótica dupla', 'T$ 60', 'Brutalidade em dobro, exige treino específico.', '1d8/1d8', '20/x3'),
    item('Corrente com cravos', 'arma exótica', 'T$ 25', 'Alcance e manobras: agarrar, derrubar, desarmar de longe.', '2d4', '20/x2'),
    item('Pistola', 'arma de fogo', 'T$ 250', 'Um tiro barulhento e devastador; recarga lenta e pólvora cara.', '2d6', '19/x3'),
    item('Mosquete', 'arma de fogo', 'T$ 500', 'Fuzil primitivo: dano enorme, fumaça e espera.', '2d8', '19/x3'),
    item('Granada / bomba alquímica', 'item alquímico', 'T$ 50', 'Explosão em área pequena: dano de fogo, Reflexos reduz.', '3d6 (área)', '—'),
    // Armaduras e escudos
    item('Armadura acolchoada', 'armadura leve', 'T$ 5', 'Pano grosso acolchoado: melhor que nada, pior que couro.', '', '', '+1', '0'),
    item('Armadura de couro', 'armadura leve', 'T$ 10', 'Leve e silenciosa: o padrão de ladinos e caçadores.', '', '', '+2', '0'),
    item('Couro batido', 'armadura leve', 'T$ 25', 'Couro endurecido reforçado: um passo acima do couro comum.', '', '', '+3', '−1'),
    item('Gibão de peles', 'armadura média', 'T$ 15', 'Peles grossas de bárbaro: quente, rústico, eficaz.', '', '', '+4', '−3'),
    item('Cota de malha', 'armadura média', 'T$ 150', 'Anéis de metal entrelaçados: proteção sólida, barulho incluso.', '', '', '+5', '−5'),
    item('Peitoral de aço', 'armadura média', 'T$ 200', 'Placa no tronco, mobilidade nos membros.', '', '', '+6', '−4'),
    item('Armadura de placas (meia)', 'armadura pesada', 'T$ 600', 'Placas parciais: tanque com alguma mobilidade.', '', '', '+7', '−7'),
    item('Armadura completa', 'armadura pesada', 'T$ 1.500', 'O tanque de guerra medieval: Defesa máxima, furtividade zero.', '', '', '+10', '−10'),
    item('Escudo leve', 'escudo', 'T$ 5', 'Defesa extra sem ocupar totalmente a mão.', '', '', '+1', '−1'),
    item('Escudo pesado', 'escudo', 'T$ 15', 'Parede portátil: ocupa a mão, salva a vida.', '', '', '+2', '−2'),
    item('Escudo de corpo (pavês)', 'escudo', 'T$ 30', 'Escudo enorme de cerco: cobertura quase total, mobilidade mínima.', '', '', '+4', '−10'),
    // Equipamento e consumíveis
    item('Poção de cura', 'item mágico consumível', 'T$ 50', 'Recupera PV ao beber: o clássico salva-vidas de mochila.', 'cura 2d8+2 (típico)'),
    item('Poção de cura maior', 'item mágico consumível', 'T$ 300', 'Versão forte: levanta quem estava caído e ainda sobra.', 'cura maior'),
    item('Antídoto', 'item alquímico', 'T$ 50', 'Bônus/neutralização contra veneno comum.', ''),
    item('Fogo alquímico', 'item alquímico', 'T$ 20', 'Frasco que incendeia ao quebrar: dano de fogo e chamas persistentes.', '1d6 + fogo contínuo'),
    item('Ácido', 'item alquímico', 'T$ 10', 'Frasco corrosivo arremessável.', '1d6 ácido'),
    item('Kit de aventureiro', 'equipamento', 'T$ 10', 'Mochila, corda, tochas, rações e o básico da estrada.'),
    item('Ferramentas de ladrão', 'equipamento', 'T$ 30', 'Gazuas e sondas: sem elas, fechadura é parede.'),
    item('Kit de curandeiro', 'equipamento', 'T$ 50', 'Bandagens, ervas e instrumentos: bônus em Cura.'),
    item('Kit de alquimia', 'equipamento', 'T$ 50', 'Vidros e reagentes para preparar itens alquímicos.'),
    item('Símbolo sagrado', 'foco divino', 'T$ 25', 'Foco de clérigos e paladinos: sem ele, algumas magias falham.'),
    item('Grimório', 'foco arcano', 'T$ 100', 'Livro de magias do mago: sem ele, sem preparar magia nova.'),
    item('Foco arcano (varinha/cajado/cristal)', 'foco arcano', 'T$ 50', 'Canaliza a magia do bruxo e barateia conjurações conforme o caminho.'),
    item('Corda (15m)', 'equipamento', 'T$ 1', 'Resolve metade dos problemas de masmorra.'),
    item('Tocha / lanterna', 'equipamento', 'T$ 1 / T$ 7', 'Luz mundana: barata, apagável e denunciadora.'),
    item('Ração de viagem (dia)', 'equipamento', 'T$ 1', 'Comida seca que dura: fome não espera herói.'),
    item('Cavalo de montaria', 'animal', 'T$ 75', 'Transporte e carga; cavalo de guerra custa bem mais.'),
    item('Mochila de carga / mula', 'animal/equipamento', 'T$ 8 / T$ 30', 'Carrega o tesouro para você continuar andando.'),
    // Itens mágicos (exemplos de categoria)
    item('Arma mágica +1 a +5', 'item mágico', 'varia', 'Bônus mágico de ataque e dano; quanto maior, mais rara e cara. Efeitos especiais (flamejante, gélida, sagrada) somam por cima.'),
    item('Armadura mágica +1 a +5', 'item mágico', 'varia', 'Bônus mágico de Defesa além do bônus da armadura; efeitos como resistência a energia são comuns.'),
    item('Anel de proteção', 'item mágico', 'varia', 'Bônus de Defesa e/ou resistência enquanto usado.'),
    item('Manto da resistência', 'item mágico', 'varia', 'Bônus em todos os testes de resistência.'),
    item('Botas de velocidade / voo', 'item mágico', 'varia', 'Deslocamento extra ou voo por tempo limitado ao ativar.'),
    item('Amuleto de saúde / força', 'item mágico', 'varia', 'Aumenta um atributo enquanto usado (Constituição, Força etc.).'),
    item('Varinha mágica', 'item mágico', 'varia', 'Armazena uma magia com cargas: conjura sem gastar PM, até acabar.'),
    item('Pergaminho mágico', 'item mágico consumível', 'varia', 'Magia escrita que se conjura uma vez ao ler, mesmo sem conhecê-la (com teste, se fora da lista).'),
    item('Mochila de carga mágica', 'item mágico', 'varia', 'Cabe muito mais do que parece e pesa o mesmo: o sonho de todo saqueador.'),
    item('Artefato', 'item mágico único', 'inestimável', 'Item de lenda com poderes e vontade própria às vezes: move campanhas inteiras.')
  ];

  function monster(name, nd, type, size, atkName, atkBonus, atkDamage, abilities, summary, treasure) {
    // Estatísticas plausíveis derivadas do ND para ficha pronta de mesa;
    // ajuste fino conforme o livro/suplemento da sua campanha.
    var defense = 12 + Math.round(nd * 1.2);
    var hp = Math.max(4, Math.round(nd * 14 + 6));
    var pm = Math.max(0, Math.round(nd * 2));
    var base = Math.round(nd / 3);
    return { name: name, nd: nd, type: type, size: size, defense: defense,
      hp: hp, pm: pm,
      attributes: { for: base + 1, des: base, con: base + 1, int: base - 1, sab: base, car: base - 1 },
      skills: 'Percepção +' + (4 + nd) + ', Iniciativa +' + (2 + nd) +
        ', Fortitude +' + (4 + nd) + ', Reflexos +' + (2 + nd) +
        ', Vontade +' + (2 + nd),
      attacks: [{ name: atkName, bonus: atkBonus, damage: atkDamage }],
      abilities: abilities, summary: summary,
      treasure: treasure || 'padrão' };
  }
  var monsters = [
    monster('Goblin saqueador', 0.5, 'humanoide', 'Pequeno', 'Espada curta', 4, '1d6+1', ['Furtivo: bônus para se esconder e emboscar.', 'Em bando: bônus de ataque cercado de aliados.'], 'Pequeno, esperto e covarde sozinho; em bando, vira problema. Vive de emboscada e saque.', 'metade do padrão'),
    monster('Rato gigante', 0.5, 'animal', 'Pequeno', 'Mordida', 4, '1d4+1', ['Doença: mordida pode transmitir doença (Fortitude).'], 'Esgoto e celeiro: sozinho é nojo, em enxame é perigo.', 'nenhum'),
    monster('Esqueleto', 1, 'morto-vivo', 'Médio', 'Espada enferrujada', 5, '1d6+2', ['Imune a veneno, sono e efeitos mentais.', 'Resistente a dano perfurante/cortante; fraco contra contusão.'], 'Ossos animados por magia: sem medo, sem cansaço, sem piedade.', 'nenhum'),
    monster('Zumbi', 1, 'morto-vivo', 'Médio', 'Pancada', 5, '1d6+3', ['Imune a veneno e efeitos mentais.', 'Lento: uma ação por rodada, mas não para.'], 'Cadáver faminto que só para quando desmontado.', 'nenhum'),
    monster('Lobo', 1, 'animal', 'Médio', 'Mordida', 6, '1d6+2', ['Derrubar: mordida pode derrubar o alvo.', 'Faro e caça em matilha.'], 'Predador de matilha: cerca, testa e derruba o mais fraco.', 'nenhum'),
    monster('Bandido', 1, 'humanoide', 'Médio', 'Espada curta', 5, '1d6+2', ['Ataque furtivo leve.', 'Covarde: foge se o líder cai.'], 'Assaltante de estrada comum: perigoso em grupo, negociável sozinho.', 'padrão'),
    monster('Orc brutamontes', 2, 'humanoide', 'Médio', 'Machado grande', 7, '1d12+4', ['Fúria breve: dano extra quando ferido.', 'Visão no escuro.'], 'Força bruta e orgulho: bate primeiro, pergunta nunca.', 'padrão'),
    monster('Aranha gigante', 2, 'animal/monstro', 'Médio', 'Mordida venenosa', 7, '1d6+2 + veneno', ['Veneno: dano de atributo (Fortitude).', 'Teia: prende alvos à distância.', 'Escala paredes e teto.'], 'Emboscadora de teto: teia, veneno e paciência.', 'nenhum'),
    monster('Carniçal (ghoul)', 2, 'morto-vivo', 'Médio', 'Garras', 7, '1d6+3', ['Paralisia pelo toque (Fortitude).', 'Fome de carne: ataca quem cai.'], 'Morto-vivo faminto cujo toque trava o corpo da vítima.', 'metade do padrão'),
    monster('Bugbear', 3, 'humanoide', 'Médio', 'Maça grande', 9, '1d10+4', ['Furtivo apesar do tamanho.', 'Ataque furtivo.'], 'Goblinóide grande e silencioso: o susto que bate forte.', 'padrão'),
    monster('Ogros', 3, 'humanoide gigante', 'Grande', 'Clava enorme', 9, '2d6+6', ['Alcance maior pelo tamanho.', 'Burro e faminto: fácil de enganar, difícil de parar.'], 'Montanha de músculo e apetite: um golpe muda a luta.', 'padrão'),
    monster('Lobisomem', 4, 'humanoide (licantropo)', 'Médio', 'Garras e mordida', 10, '1d8+4', ['Redução de dano, exceto prata.', 'Licantropia: mordida pode transmitir a maldição.', 'Faro e regeneração leve sob a lua.'], 'Fera e homem na mesma pele: prata e distância são seus amigos.', 'padrão'),
    monster('Vampiro menor / cria', 5, 'morto-vivo', 'Médio', 'Garras', 11, '1d8+4', ['Drenar energia/vida pelo toque.', 'Forma de névoa/morcego para fugir.', 'Fraquezas: luz do sol, símbolo sagrado, estaca.'], 'Predador noturno elegante e faminto; o senhor dele é bem pior.', 'dobro do padrão'),
    monster('Troll', 5, 'gigante', 'Grande', 'Garras', 11, '1d8+6', ['Regeneração: recupera PV por rodada, exceto fogo/ácido.', 'Faro e apetite infinito.'], 'Regenera de quase tudo: queime ou corte e corra.', 'padrão'),
    monster('Múmia', 5, 'morto-vivo', 'Médio', 'Pancada', 11, '1d8+5', ['Maldição/podridão pelo toque.', 'Medo ao vê-la pela primeira vez (Vontade).', 'Fraca contra fogo.'], 'Guardiã de tumba: o toque apodrece e a presença apavora.', 'dobro do padrão'),
    monster('Minotauro selvagem', 4, 'humanoide monstruoso', 'Grande', 'Machado e chifres', 10, '2d6+5', ['Investida com chifres: dano extra.', 'Nunca se perde em labirinto.'], 'Fera de labirinto: força, chifres e memória de caminho.', 'padrão'),
    monster('Harpia', 4, 'humanoide monstruoso', 'Médio', 'Garras', 9, '1d6+3', ['Canto hipnótico: atrai vítimas (Vontade).', 'Voo.'], 'Canta, atrai e rasga: tampe os ouvidos ou voe junto.', 'padrão'),
    monster('Medusa', 6, 'humanoide monstruoso', 'Médio', 'Arco / serpentes', 11, '1d8+3', ['Olhar petrificante (Fortitude): vira estátua.', 'Serpentes venenosas.'], 'Não olhe nos olhos: espelho, olhos fechados ou estátua nova no jardim.', 'dobro do padrão'),
    monster('Basilisco', 5, 'monstro', 'Médio', 'Mordida', 10, '1d8+4', ['Olhar petrificante (Fortitude).', 'Oito patas, paciência de pedra.'], 'Lagarto cujo olhar transforma gente em decoração.', 'metade do padrão'),
    monster('Quimera', 7, 'monstro', 'Grande', 'Mordidas e garras', 13, '2d6+6', ['Três cabeças: vários ataques.', 'Sopro de fogo (Reflexos).', 'Voo desajeitado.'], 'Leão, cabra e dragão costurados: ataca de todos os jeitos.', 'padrão'),
    monster('Manticora', 6, 'monstro', 'Grande', 'Espinhos da cauda', 12, '1d8+4 (à distância)', ['Rajada de espinhos.', 'Voo e mordida.'], 'Rosto humano, corpo de leão, cauda de escorpião atiradora.', 'padrão'),
    monster('Hidra', 8, 'monstro', 'Enorme', 'Mordidas (várias cabeças)', 14, '1d10+6 por cabeça', ['Várias cabeças atacam.', 'Cabeça cortada renasce em dobro, exceto com fogo.', 'Regeneração.'], 'Cortar cabeça sem queimar é multiplicar o problema.', 'padrão'),
    monster('Dragão jovem', 7, 'dragão', 'Grande', 'Mordida e garras', 13, '2d6+6', ['Sopro elemental em área (Reflexos).', 'Voo, sentidos aguçados, medo (presença).'], 'Mesmo jovem, dragão é dragão: sopro, voo e orgulho.', 'dobro do padrão'),
    monster('Dragão adulto', 12, 'dragão', 'Enorme', 'Mordida', 18, '2d8+10', ['Sopro devastador.', 'Magia inata e presença aterradora.', 'Voo e cauda que varre fileiras.'], 'Catástrofe com asas e tesouro: negociar costuma ser mais barato que lutar.', 'tesouro de dragão'),
    monster('Dragão ancião', 17, 'dragão', 'Colossal', 'Mordida', 23, '4d6+14', ['Sopro apocalíptico.', 'Magia poderosa e inteligência secular.', 'Presença que quebra exércitos.'], 'Lenda viva: heróis de nível máximo pensam duas vezes.', 'tesouro lendário'),
    monster('Demônio menor (imp/quasit)', 3, 'extraplanar', 'Pequeno', 'Ferrão/garras', 8, '1d4+2 + veneno', ['Invisibilidade/forma animal.', 'Resistência a magia e elementos.', 'Fala línguas e adora contrato.'], 'Pequeno, venenoso e negociador: o perigo é a conversa.', 'padrão'),
    monster('Demônio maior', 11, 'extraplanar', 'Grande', 'Garras', 17, '2d8+9', ['Magia inata (teleporte, medo, dano).', 'Resistência a quase tudo, exceto armas sagradas.', 'Convoca demônios menores.'], 'Pesadelo dos infernos em pessoa: banimento é plano, não luxo.', 'dobro do padrão'),
    monster('Anjo / arconte', 10, 'extraplanar', 'Médio', 'Espada flamejante', 16, '2d6+7 + fogo', ['Aura de proteção e medo contra o mal.', 'Voo, cura e magia divina inata.'], 'Mensageiro celestial: aliado improvável, juiz severo.', 'nenhum'),
    monster('Golem de pedra', 9, 'construto', 'Grande', 'Pancada', 15, '2d8+8', ['Imune a magia comum, veneno e efeitos mentais.', 'Redução de dano alta.', 'Lentidão mágica em área (versões).'], 'Estátua que anda e esmaga: magia comum escorre, martelo funciona.', 'nenhum'),
    monster('Golem de ferro', 13, 'construto', 'Grande', 'Pancada', 19, '2d10+10', ['Imune a magia, fogo o fortalece.', 'Sopro de gás venenoso (versões).'], 'Máquina de guerra de ferro: não cansa, não negocia.', 'nenhum'),
    monster('Elemental do fogo', 5, 'elemental', 'Médio/Grande', 'Pancada flamejante', 11, '1d8+4 + fogo', ['Corpo de fogo: queima quem toca.', 'Imune a fogo, fraco contra frio/água.'], 'Chama viva com mau humor: água e distância.', 'nenhum'),
    monster('Elemental da terra', 6, 'elemental', 'Grande', 'Pancada', 12, '2d6+7', ['Atravessa pedra/terra.', 'Redução de dano.'], 'Montanha ambulante: derruba muralha e herói com a mesma facilidade.', 'nenhum'),
    monster('Elemental do ar', 5, 'elemental', 'Grande', 'Pancada de vento', 11, '1d8+4', ['Voo perfeito e redemoinho que carrega vítimas.', 'Difícil de acertar de perto.'], 'Tornado com vontade: arqueiros e âncoras, por favor.', 'nenhum'),
    monster('Elemental da água', 5, 'elemental', 'Grande', 'Pancada', 11, '1d8+6', ['Nada e respira na água.', 'Redemoinho aquático afoga e arrasta.'], 'Onda viva: em terra é problema, no rio é sentença.', 'nenhum'),
    monster('Gigante das colinas', 7, 'gigante', 'Grande', 'Clava / pedra arremessada', 13, '2d8+8', ['Arremessa pedras enormes.', 'Alcance e força bruta.'], 'Burro, faminto e do tamanho de uma casa pequena.', 'padrão'),
    monster('Gigante do fogo', 10, 'gigante', 'Grande', 'Espada enorme', 16, '3d6+10', ['Imune a fogo, forja armas de guerra.', 'Arremessa rochas em chamas.'], 'Ferreiro de guerra gigante: disciplina e calor.', 'dobro do padrão'),
    monster('Beholder / olho tirano (equivalente)', 11, 'aberração', 'Grande', 'Raios oculares', 16, 'efeitos variados', ['Raios mágicos variados a cada rodada.', 'Cone antimagia do olho central.', 'Voo por flutuação.'], 'Esfera de olhos e paranoia: cada olhar é uma magia diferente. (Use o nome da sua mesa/livro.)', 'dobro do padrão'),
    monster('Devorador de mentes (equivalente)', 8, 'aberração', 'Médio', 'Tentáculos', 13, '1d6+3 + drenar cérebro', ['Explosão mental em cone (Vontade).', 'Tentáculos extraem cérebro de alvo agarrado.'], 'Polvo humanoide que come pensamento: proteja a cabeça, literalmente.', 'padrão'),
    monster('Kraken', 15, 'monstro', 'Colossal', 'Tentáculos', 21, '2d8+12', ['Agarra navios e tripulações.', 'Jato de tinta e tempestade ao redor.'], 'O mar inteiro vira inimigo: tentáculo, onda e naufrágio.', 'tesouro de naufrágio'),
    monster('Tarrasque (equivalente lendário)', 20, 'monstro', 'Colossal', 'Mordida', 26, '4d8+16', ['Regeneração absurda e carapaça que reflete magia.', 'Presença de fim de mundo.'], 'Catástrofe ambulante de fim de campanha: sobreviver já é vitória.', 'nenhum'),
    monster('Lefou aberrante / cria da Tormenta', 4, 'aberração', 'Médio', 'Garras', 10, '1d8+4', ['Poderes de tormenta variados (carapaça, tentáculo, olhar).', 'Resistência a efeitos mentais.'], 'Gente deformada pela Tormenta até virar ameaça: tragédia com garras.', 'metade do padrão'),
    monster('Demônio da Tormenta (lefeu menor)', 8, 'aberração', 'Grande', 'Garras e tentáculos', 14, '2d6+7', ['Forma impossível: ataques de vários ângulos.', 'Aura de corrupção/medo.', 'Resistência a magia.'], 'A Tormenta com corpo: olhar demais já faz mal.', 'padrão'),
    monster('Cavaleiro negro / campeão caído', 9, 'humanoide', 'Médio', 'Espada grande', 15, '2d6+8', ['Golpe sombrio com dano de trevas.', 'Aura de medo.', 'Montaria pesadelar (versões).'], 'Paladino que caiu e gostou: honra invertida, lâmina afiada.', 'dobro do padrão'),
    monster('Necromante', 8, 'humanoide conjurador', 'Médio', 'Magias', 12, 'magias de necromancia', ['Anima e comanda mortos-vivos.', 'Drena vida e causa medo.'], 'O exército dele já morreu uma vez e voltou pior.', 'dobro do padrão'),
    monster('Mago de guerra', 9, 'humanoide conjurador', 'Médio', 'Magias', 13, 'bola de fogo etc.', ['Magias arcanas até o 4º círculo.', 'Defesas mágicas preparadas.'], 'Artilharia com cérebro: silencie, agarre ou fuja da área.', 'dobro do padrão'),
    monster('Clérigo maligno', 8, 'humanoide conjurador', 'Médio', 'Maça e magias', 13, '1d8+4 / magias', ['Magias divinas de trevas e cura própria.', 'Comanda mortos-vivos.'], 'Fé a serviço do mal: cura os seus, amaldiçoa os seus.', 'dobro do padrão'),
    monster('Assassino', 7, 'humanoide', 'Médio', 'Adagas envenenadas', 14, '1d6+4 + furtivo', ['Ataque furtivo alto.', 'Veneno e fuga preparada.'], 'Um golpe, um corpo, nenhum rastro — se der tudo certo para ele.', 'dobro do padrão'),
    monster('Guarda de elite / veterano', 5, 'humanoide', 'Médio', 'Espada longa', 11, '1d8+5', ['Formação: bônus lutando ao lado de aliados.', 'Disciplina contra medo.'], 'Soldado profissional: sozinho é duro, em fileira é muralha.', 'padrão'),
    monster('Urso-coruja', 4, 'monstro', 'Grande', 'Garras e bico', 10, '1d8+5', ['Abraço esmagador ao acertar as duas garras.', 'Faro e fúria territorial.'], 'Urso com cabeça de coruja e zero paciência.', 'nenhum'),
    monster('Grifo', 5, 'monstro', 'Grande', 'Garras e bico', 11, '1d8+5', ['Voo e mergulho com dano extra.', 'Defende ninho/tesouro com fúria.'], 'Águia e leão: o céu tem dono e ele cobra pedágio.', 'padrão (ninho)'),
    monster('Pégaso', 3, 'monstro', 'Grande', 'Coices', 8, '1d6+3', ['Voo veloz.', 'Inteligente e orgulhoso: aceita cavaleiro digno.'], 'Cavalo alado de lenda: montaria de herói, não de qualquer um.', 'nenhum'),
    monster('Unicórnio', 5, 'monstro', 'Grande', 'Chifre', 11, '1d10+5', ['Cura e neutraliza veneno pelo chifre.', 'Teleporte curto e resistência a magia.'], 'Pureza com chifre afiado: ajuda os puros, fura os outros.', 'nenhum'),
    monster('Fada travessa (pixie)', 2, 'fada', 'Pequeno', 'Arco minúsculo', 8, '1d4 + sono', ['Invisibilidade e magias de ilusão.', 'Flechas de sono/memória.'], 'Minúscula, invisível e com senso de humor perigoso.', 'metade do padrão'),
    monster('Dríade', 4, 'fada', 'Médio', 'Magias da natureza', 9, 'encanto/plantas', ['Funde-se à árvore.', 'Encanta e emaranha invasores.'], 'Espírito da árvore: a floresta inteira defende ela.', 'padrão'),
    monster('Sátiro', 3, 'fada', 'Médio', 'Flauta / adaga', 8, '1d6+2', ['Música que encanta, assusta ou faz dormir.', 'Pés de bode: salto e corrida.'], 'Festa, vinho e flauta mágica: cuidado com o convite.', 'metade do padrão')
  ];

  var gods = [
    ['Aharadak', 'Tormenta e corrupção', 'O deus da Tormenta: loucura, deformidade e o fim do mundo como conhecemos.'],
    ['Allihanna', 'Natureza', 'Deusa da natureza selvagem: florestas, feras e o ciclo da vida.'],
    ['Arsenal', 'Guerra', 'Deus da guerra e das armas: estratégia, conquista e o clangor da batalha.'],
    ['Azgher', 'Sol e deserto', 'Deus do sol: luz, calor, desertos e a verdade que queima.'],
    ['Hyninn', 'Trapaça', 'Deus dos ladrões e da sorte: truque, fuga e o sorriso do hynne.'],
    ['Kallyadranoch', 'Dragões', 'Deus dos dragões: poder antigo, orgulho e tesouro.'],
    ['Khalmyr', 'Justiça', 'Deus da justiça e da ordem: lei, julgamento e a espada que pesa.'],
    ['Lena', 'Vida e cura', 'Deusa da vida: cura, nascimento e compaixão.'],
    ['Lin-Wu', 'Honra', 'Deus da honra e de Tamu-ra: disciplina, dever e a lâmina contida.'],
    ['Marah', 'Amor e paz', 'Deusa do amor: paixão, paz e os laços que movem gente.'],
    ['Megalokk', 'Monstros', 'Deus dos monstros: força bruta, fome e a fera interior.'],
    ['Nimb', 'Caos e sorte', 'Deus do caos: acaso, loucura e a moeda girando no ar.'],
    ['Oceano', 'Mares', 'Deus dos mares: tempestade, profundeza e o horizonte sem fim.'],
    ['Ragnar', 'Morte', 'Deus da morte: o fim, os mortos e o descanso (ou a falta dele).'],
    ['Sszzaas', 'Traição', 'Deus da traição e das serpentes: veneno, segredo e a facada pelas costas.'],
    ['Tanna-Toh', 'Conhecimento', 'Deusa do conhecimento: estudo, memória e a palavra escrita.'],
    ['Tauron', 'Força e minotauros', 'Deus da força: domínio, orgulho e o império dos minotauros.'],
    ['Tenebra', 'Trevas e noite', 'Deusa das trevas: noite, segredos e o que se move sem luz.'],
    ['Thyatis', 'Ressurreição e profecia', 'Deusa do renascimento: fênix, profecia e segundas chances.'],
    ['Valkaria', 'Ambição e humanidade', 'Deusa da ambição: conquista, glória e o desejo de ir além.'],
    ['Wynna', 'Magia', 'Deusa da magia: o tecido arcano do mundo e quem o tece.']
  ].map(function (g) {
    return { name: g[0], domain: g[1], summary: g[2],
      obligations: 'Devotos seguem as obrigações e proibições da fé; quebrá-las pode custar os poderes concedidos até a expiação.' };
  });

  var rules = [
    ['Teste de perícia', 'Role 1d20 + metade do nível + atributo; se treinada, some +2 (níveis 1–6), +4 (7–14) ou +6 (15–20). Igualar ou passar a CD é sucesso.'],
    ['Atributos', 'O valor já é o modificador: 0 é a média humana, +2 é bem acima, −1 é abaixo. Criação com 10 pontos: 1 custa 1, 2 custa 2, 3 custa 4, 4 custa 7; −1 devolve 1. Some os ajustes raciais depois.'],
    ['PV e PM', 'PV inicial = PV da classe + Constituição; a cada nível, +PV/nível + Constituição. PM = PM/nível × nível, + atributo-chave se a classe conjura. PM gastam em poderes e magias e voltam com descanso.'],
    ['Defesa', 'Defesa = 10 + Destreza + bônus de armadura + escudo + outros. Ataque (Luta/Pontaria) que iguala ou passa a Defesa acerta.'],
    ['CD de magia', 'CD = 10 + metade do nível + atributo-chave. Aprimoramentos custam PM extra e o total gasto numa magia não passa seu nível (limite geral).'],
    ['Custo de magia', 'Círculo define o custo base: 1º = 1 PM, 2º = 3 PM, 3º = 6 PM, 4º = 10 PM, 5º = 15 PM. Aprimorar soma PM por cima.'],
    ['Ações na rodada', 'Em geral: uma ação padrão + uma de movimento (ou duas de movimento), mais ações livres e uma reação. Ação completa consome o turno.'],
    ['Crítico', 'Rolagem natural dentro da margem de ameaça da arma (ex.: 19–20) que acerta vira crítico: multiplique os dados de dano pelo multiplicador (x2, x3...). Bônus fixos não multiplicam, em geral.'],
    ['Ataque de oportunidade', 'Sair da área ameaçada ou baixar a guarda perto do inimigo pode gerar um ataque gratuito dele (reação).'],
    ['Flanquear / desprevenido', 'Atacar de lados opostos com aliado ou pegar o alvo desprevenido dá bônus e habilita ataque furtivo.'],
    ['Cobertura e camuflagem', 'Cobertura soma Defesa/Reflexos; camuflagem dá chance de o ataque errar mesmo acertando. Escuridão total = camuflagem total para quem não enxerga.'],
    ['Testes de resistência', 'Fortitude (corpo), Reflexos (esquiva) e Vontade (mente) são perícias como as outras: metade do nível + atributo + treino.'],
    ['Dano e morte', 'PV a 0 ou menos: caído e morrendo, com testes para estabilizar; dano massivo ou PV muito negativo mata. Cura estabiliza e levanta.'],
    ['Descanso', 'Noite de sono recupera 1 PV e 1 PM por nível; condições ruins (fome, vigília, desconforto) recuperam metade ou nada.'],
    ['Condições', 'Abalado, apavorado, atordoado, caído, cego, confuso, desprevenido, enredado, fatigado, imobilizado, invisível, paralisado etc. impõem penalidades e limites próprios — anote na ficha e confira a condição exata no livro.'],
    ['Manobras', 'Agarrar, derrubar, desarmar, empurrar e quebrar são testes opostos (geralmente Luta contra Luta/Reflexos/Fortitude do alvo).'],
    ['Dano de atributo e dreno', 'Veneno, doença e magias podem reduzir atributos ou drenar níveis: penalidades em cascata até restaurar.'],
    ['Redução de dano e resistência', 'RD reduz dano físico por golpe; resistência reduz um tipo de energia. Vulnerabilidade aumenta o dano recebido daquele tipo.'],
    ['Carga e equipamento', 'Força define carga confortável; excesso reduz deslocamento e penaliza perícias físicas. Armadura tem penalidade própria em perícias de Destreza/Força.'],
    ['Subir de nível', 'A cada nível: +PV, +PM, metade do nível sobe a cada dois, e em geral um poder novo (de classe ou geral). Atributo sobe em marcos definidos pela progressão.'],
    ['Multiclasse', 'Ao subir de nível, pode pegar nível em outra classe: ganha PV/PM e habilidades dela, mas atrasa os marcos da classe principal.'],
    ['Origem', 'Escolha dois benefícios da origem (perícias e/ou poderes gerais da lista dela) e comece com os itens dela. Origem conta a vida antes da aventura.'],
    ['Devoto e obrigações', 'Clérigos, druidas e paladinos recebem poderes concedidos da divindade e devem seguir suas obrigações; violar pode suspender os poderes.'],
    ['Parceiros', 'Parceiro (animal, montaria, ajudante, autômato) age junto, tem ficha simplificada e evolui com o dono; não é um segundo personagem completo.'],
    ['Tesouro e tibares', 'T$ (tibares) é a moeda. Ameaças rendem tesouro conforme ND; itens mágicos são raros e mudam o equilíbrio — mestre controla o fluxo.'],
    ['ND (Nível de Desafio)', 'ND indica para que nível de grupo a ameaça é um desafio justo. ND igual ao nível do grupo = luta séria; muito acima = fuga ou morte.'],
    ['Tormenta e corrupção', 'Áreas da Tormenta deformam corpo e mente: poderes de tormenta são fortes e cobram preço narrativo e social.'],
    ['Arton em uma frase', 'Mundo de fantasia heroica com deuses presentes, reinos em guerra, a Tormenta corroendo o norte e heróis que viram lenda — ou estátua.']
  ].map(function (r) { return { name: r[0], summary: r[1] }; });

  // ===== Catálogo completo dos livros da mesa (Livro Básico, Ameaças,
  // Heróis e Deuses de Arton): listas conferidas por fonte; resumos
  // próprios, sem texto de livro. =====
  races = [{"name": "Humano", "attributes": "+1 em 3 atributos à escolha", "size": "Médio", "speed": "9m", "summary": "O povo mais numeroso e adaptável de Arton: liberdade de atributos e um benefício extra servem a qualquer classe.", "abilities": ["Versátil"], "source": "Livro Básico"}, {"name": "Anão", "attributes": "DES −1, CON +2, SAB +1", "size": "Médio", "speed": "6m", "summary": "Povo das montanhas, longevo e teimoso: lento para correr, dificílimo de derrubar, mestre de pedra e metal.", "abilities": ["Conhecimento das Rochas", "Devagar e Sempre", "Duro como Pedra", "Tradição de Heredrimm"], "source": "Livro Básico", "attributeBonuses": {"des": -1, "con": 2, "sab": 1}}, {"name": "Dahllan", "attributes": "DES +1, INT −1, SAB +2", "size": "Médio", "speed": "9m", "summary": "Descendentes de dríades, meio gente e meio planta, ligadas às florestas e à magia natural.", "abilities": ["Amiga das Plantas", "Armadura de Allihanna", "Empatia Selvagem"], "source": "Livro Básico", "attributeBonuses": {"des": 1, "int": -1, "sab": 2}}, {"name": "Elfo", "attributes": "DES +1, CON −1, INT +2", "size": "Médio", "speed": "12m", "summary": "Graciosos, longevos e orgulhosos, de sentidos aguçados e afinidade com magia arcana.", "abilities": ["Graça de Glórienn", "Sangue Mágico", "Sentidos Élficos"], "source": "Livro Básico", "attributeBonuses": {"des": 1, "con": -1, "int": 2}}, {"name": "Goblin", "attributes": "DES +2, INT +1, CAR −1", "size": "Pequeno", "speed": "9m", "summary": "Pequenos, espertos e engenhosos, mestres de improvisar e sobreviver onde outros desistem.", "abilities": ["Engenhoso", "Espelunqueiro", "Peste Esguia", "Rato das Ruas"], "source": "Livro Básico", "attributeBonuses": {"des": 2, "int": 1, "car": -1}}, {"name": "Hynne", "attributes": "FOR −1, DES +2, CAR +1", "size": "Pequeno", "speed": "6m", "summary": "Pequeninos sortudos e bon-vivants, difíceis de acertar e de manter presos ou tristes.", "abilities": ["Arremessador", "Pequeno e Rechonchudo", "Sorte Salvadora"], "source": "Livro Básico", "attributeBonuses": {"for": -1, "des": 2, "car": 1}}, {"name": "Kliren", "attributes": "FOR −1, INT +2, CAR +1", "size": "Pequeno", "speed": "6m", "summary": "Meio-gnomos curiosos e falantes, apaixonados por engenhocas e histórias.", "abilities": ["Híbrido", "Engenhosidade", "Ossos Frágeis", "Vanguardista"], "source": "Livro Básico", "attributeBonuses": {"for": -1, "int": 2, "car": 1}}, {"name": "Lefou", "attributes": "+1 em 3 atributos à escolha (exceto CAR), CAR −1", "size": "Médio", "speed": "9m", "summary": "Gente tocada pela Tormenta ainda no ventre, com marcas da corrupção e poderes que ninguém pediu.", "abilities": ["Cria da Tormenta", "Deformidade"], "source": "Livro Básico", "attributeBonuses": {"car": -1}}, {"name": "Medusa", "attributes": "DES +2, CAR +1", "size": "Médio", "speed": "9m", "summary": "Mulheres de cabelos de serpente cujo olhar pode atordoar; temidas e fascinantes.", "abilities": ["Cria de Megalokk", "Natureza Venenosa", "Olhar Atordoante"], "source": "Livro Básico", "attributeBonuses": {"des": 2, "car": 1}}, {"name": "Minotauro", "attributes": "FOR +2, CON +1, SAB −1", "size": "Médio", "speed": "9m", "summary": "Povo bovino forte e orgulhoso, de cultura militar, faro apurado e memória para caminhos.", "abilities": ["Chifres", "Couro Rígido", "Faro", "Medo de Altura"], "source": "Livro Básico", "attributeBonuses": {"for": 2, "con": 1, "sab": -1}}, {"name": "Osteon", "attributes": "+1 em 3 atributos à escolha (exceto CON), CON −1", "size": "Médio", "speed": "9m", "summary": "Esqueletos que mantiveram a alma: não comem nem dormem, mas pagam o preço da não-vida.", "abilities": ["Armadura Óssea", "Memória Póstuma", "Natureza Esquelética", "Preço da Não Vida"], "source": "Livro Básico", "attributeBonuses": {"con": -1}}, {"name": "Qareen", "attributes": "INT +1, SAB −1, CAR +2", "size": "Médio", "speed": "9m", "summary": "Descendentes de gênios elementais: a magia responde a eles quase como a um pedido.", "abilities": ["Desejos", "Resistência Elemental", "Tatuagem Mística"], "source": "Livro Básico", "attributeBonuses": {"int": 1, "sab": -1, "car": 2}}, {"name": "Sereia/Tritão", "attributes": "+1 em 3 atributos à escolha", "size": "Médio", "speed": "9m (natação maior)", "summary": "Povo do mar que assume forma humana em terra e volta à cauda na água.", "abilities": ["Canção dos Mares", "Mestre do Tridente", "Transformação Anfíbia"], "source": "Livro Básico"}, {"name": "Sílfide", "attributes": "FOR −2, DES +1, CAR +2", "size": "Pequeno", "speed": "6m (voo)", "summary": "Fadinhas aladas, leves e travessas, com magia feérica inata.", "abilities": ["Asas de Borboleta", "Espírito da Natureza", "Magia das Fadas"], "source": "Livro Básico", "attributeBonuses": {"for": -2, "des": 1, "car": 2}}, {"name": "Suraggel (Aggelus)", "attributes": "SAB +2, CAR +1", "size": "Médio", "speed": "9m", "summary": "Descendentes de seres celestiais: luz, cura e presença sagrada no sangue.", "abilities": ["Herança Divina", "Luz Sagrada"], "source": "Livro Básico", "attributeBonuses": {"sab": 2, "car": 1}}, {"name": "Suraggel (Sulfure)", "attributes": "DES +2, INT +1", "size": "Médio", "speed": "9m", "summary": "Descendentes de seres abissais: sombra, astúcia e poder profano no sangue.", "abilities": ["Herança Divina", "Sombras Profanas"], "source": "Livro Básico", "attributeBonuses": {"des": 2, "int": 1}}, {"name": "Trog", "attributes": "FOR +1, CON +2, INT −1", "size": "Médio", "speed": "9m", "summary": "Homens-lagarto primitivos e subterrâneos, de mordida forte e fedor defensivo.", "abilities": ["Mau Cheiro", "Mordida", "Reptiliano", "Sangue Frio"], "source": "Livro Básico", "attributeBonuses": {"for": 1, "con": 2, "int": -1}}, {"name": "Bugbear", "attributes": "FOR +2, DES +1, CAR −1", "size": "Médio", "speed": "9m", "summary": "Goblinoides enormes que se alimentam do medo alheio: força bruta, faro de predador e presença aterrorizante.", "abilities": ["Empunhadura Poderosa", "Saborear Pavor", "Sentidos de Predador"], "source": "Ameaças de Arton", "attributeBonuses": {"for": 2, "des": 1, "car": -1}}, {"name": "Centauro", "attributes": "FOR +1, INT −1, SAB +2", "size": "Grande", "speed": "12m", "summary": "Metade gente, metade cavalo: velozes, sábios e ligados às planícies; só aceitam cavaleiro por confiança extrema.", "abilities": ["Avantajado", "Cascos", "Ginete Natural", "Medo de Altura"], "source": "Ameaças de Arton", "attributeBonuses": {"for": 1, "int": -1, "sab": 2}}, {"name": "Ceratops", "attributes": "FOR +1, DES −1, CON +2, INT −1", "size": "Grande", "speed": "9m", "summary": "Povo-trovão de cabeça blindada e chifres, guerreiros tribais truculentos e resistentes.", "abilities": ["Chifres", "Paquidérmico", "Papel Tribal", "Medo de Altura"], "source": "Ameaças de Arton", "attributeBonuses": {"for": 1, "des": -1, "con": 2, "int": -1}}, {"name": "Elfo-do-Mar", "attributes": "DES +2, CON +1, INT −1", "size": "Médio", "speed": "9m (natação)", "summary": "Elfos aquáticos: respiram e lutam no mar como em casa, mas precisam voltar à água.", "abilities": ["Arsenal do Oceano", "Cria das Águas", "Dependência de Água"], "source": "Ameaças de Arton", "attributeBonuses": {"des": 2, "con": 1, "int": -1}}, {"name": "Finntroll", "attributes": "FOR −1, CON +1, INT +2", "size": "Médio", "speed": "9m", "summary": "Seres vegetais inteligentes que regeneram como planta e sofrem sob luz forte.", "abilities": ["Corpo Vegetal", "Presença Arcana", "Regeneração Vegetal", "Intolerância a Luz"], "source": "Ameaças de Arton", "attributeBonuses": {"for": -1, "con": 1, "int": 2}}, {"name": "Gnoll", "attributes": "CON +2, INT −1, SAB +1", "size": "Médio", "speed": "9m", "summary": "Povo-hiena de tribos matriarcais e código de rendição: farejam, mordem e aproveitam cada brecha.", "abilities": ["Faro", "Mordida", "Oportunista", "Rendição"], "source": "Ameaças de Arton", "attributeBonuses": {"con": 2, "int": -1, "sab": 1}}, {"name": "Golem", "attributes": "FOR +1, CAR −1 (+ chassi e tamanho)", "size": "Médio", "speed": "9m", "summary": "Construtos despertos de pedra, metal ou madeira: não comem nem dormem; o chassi define corpo e função.", "abilities": ["Chassi", "Criatura Artificial", "Fonte de Energia", "Propósito de Criação", "Tamanho"], "source": "Ameaças de Arton", "attributeBonuses": {"for": 1, "car": -1}}, {"name": "Harpia", "attributes": "DES +2, INT −1, CAR +1", "size": "Médio", "speed": "9m (voo)", "summary": "Mulheres-aladas de grito aterrorizante e garras rapinantes, donas dos céus e das ruínas.", "abilities": ["Asas de Abutre", "Cria de Masmorra", "Grito Aterrorizante", "Pés Rapinantes"], "source": "Ameaças de Arton", "attributeBonuses": {"des": 2, "int": -1, "car": 1}}, {"name": "Hobgoblin", "attributes": "DES +1, CON +2, CAR −1", "size": "Médio", "speed": "9m", "summary": "Goblinoides disciplinados e militaristas, ferreiros excelentes e estrategistas de guerrilha.", "abilities": ["Arte da Guerra", "Metalurgia Hobgoblin", "Táticas de Guerrilha"], "source": "Ameaças de Arton", "attributeBonuses": {"des": 1, "con": 2, "car": -1}}, {"name": "Kaijin", "attributes": "FOR +2, CON +1, CAR −2", "size": "Grande", "speed": "9m", "summary": "Gigantes deformados pela Tormenta: couraça rubra, corpo disforme e terror vivo em campo.", "abilities": ["Couraça Rubra", "Cria da Tormenta", "Disforme", "Terror Vivo"], "source": "Ameaças de Arton", "attributeBonuses": {"for": 2, "con": 1, "car": -2}}, {"name": "Kallyanach", "attributes": "+2 em 1 atributo ou +1 em 2 à escolha", "size": "Médio", "speed": "9m", "summary": "Descendentes de dragões ligados a Kallyadranoch: escamas, sopro e orgulho dracônico.", "abilities": ["Herança Dracônica", "Bênção de Kallyadranoch"], "source": "Ameaças de Arton"}, {"name": "Kappa", "attributes": "DES +2, CON +1, CAR −1", "size": "Pequeno", "speed": "9m (natação)", "summary": "Povo-tartaruga dos rios: carapaça dura, cura nas águas e a tigela da cabeça que não pode secar.", "abilities": ["Alma da Água", "Carapaça Kappa", "Cura das Águas", "Tigela D'água"], "source": "Ameaças de Arton", "attributeBonuses": {"des": 2, "con": 1, "car": -1}}, {"name": "Kobolds", "attributes": "FOR −1, DES +2", "size": "Pequeno", "speed": "9m", "summary": "Lagartinhos que vivem em bando: sozinhos fracos, juntos uma praga engenhosa.", "abilities": ["Enxame Escamoso", "Praga Monstruosa", "Sensibilidade a Luz", "Talentos do Bando"], "source": "Ameaças de Arton", "attributeBonuses": {"for": -1, "des": 2}}, {"name": "Meio-Orc", "attributes": "FOR +2, +1 em 1 atributo à escolha (exceto CAR e FOR)", "size": "Médio", "speed": "9m", "summary": "Filhos de dois mundos: força orc, adaptabilidade humana e preconceito dos dois lados.", "abilities": ["Adaptável", "Criatura das Profundezas", "Sangue Orc"], "source": "Ameaças de Arton", "attributeBonuses": {"for": 2}}, {"name": "Minauro", "attributes": "FOR +1, +1 em 2 atributos à escolha", "size": "Médio", "speed": "9m", "summary": "Parentes menores dos minotauros, curiosos e versáteis, sem a rigidez militar dos primos.", "abilities": ["Faro", "Mente Aberta", "Plurivalente"], "source": "Ameaças de Arton", "attributeBonuses": {"for": 1}}, {"name": "Nagah Fêmea", "attributes": "INT +1, SAB +1, CAR +1", "size": "Médio", "speed": "9m", "summary": "Povo-serpente matriarcal: torso humano, cauda constritora e dons da deusa serpente.", "abilities": ["Cauda", "Inocência Dissimulada", "Presentes de Sszzaas", "Fraquezas Ofídicas"], "source": "Ameaças de Arton", "attributeBonuses": {"int": 1, "sab": 1, "car": 1}}, {"name": "Nagah Macho", "attributes": "FOR +1, DES +1, CON +1", "size": "Médio", "speed": "9m", "summary": "Povo-serpente: os machos são os guerreiros e guardiões das comunidades nagah.", "abilities": ["Cauda", "Inocência Dissimulada", "Presentes de Sszzaas", "Fraquezas Ofídicas"], "source": "Ameaças de Arton", "attributeBonuses": {"for": 1, "des": 1, "con": 1}}, {"name": "Nezumi", "attributes": "DES +1, CON +2, INT −1", "size": "Pequeno", "speed": "9m", "summary": "Povo-rato resistente e farejador, capaz de roer caminho onde não há porta.", "abilities": ["Mão de Rato", "Pequeno, Mas Não Metade", "Roedor", "Sentidos Murídeos"], "source": "Ameaças de Arton", "attributeBonuses": {"des": 1, "con": 2, "int": -1}}, {"name": "Ogro", "attributes": "FOR +3, CON +2, INT −1, CAR −1", "size": "Grande", "speed": "9m", "summary": "Gigantes simples e imensos: quanto maior o tamanho, maior a porrada — e a ingenuidade.", "abilities": ["Quanto Maior o Tamanho…", "…Maior a Porrada!", "Camada de Ingenuidade"], "source": "Ameaças de Arton", "attributeBonuses": {"for": 3, "con": 2, "int": -1, "car": -1}}, {"name": "Orc", "attributes": "FOR +2, CON +1, INT −1", "size": "Médio", "speed": "9m", "summary": "Guerreiros brutais das cavernas, de vigor lendário e fúria em combate.", "abilities": ["Feroz", "Habitante das Cavernas", "Vigor Brutal"], "source": "Ameaças de Arton", "attributeBonuses": {"for": 2, "con": 1, "int": -1}}, {"name": "Osteon Soterrado", "attributes": "+1 em 3 atributos à escolha (exceto CON), CON −1", "size": "Médio", "speed": "9m", "summary": "Osteon preservado pelo gelo: toque gélido e o mesmo preço da não-vida dos primos.", "abilities": ["Esquife de Gelo", "Abraço Gélido", "Natureza Esquelética", "Preço da Não Vida"], "source": "Ameaças de Arton", "attributeBonuses": {"con": -1}}, {"name": "Pteros", "attributes": "DES +1, INT −1, SAB +2", "size": "Médio", "speed": "9m (voo)", "summary": "Povo-trovão alado: senhores dos céus de sentidos rapinantes e mãos rudimentares.", "abilities": ["Ligação Natural", "Mãos Rudimentares", "Pés Rapinantes", "Senhor dos Céus", "Sentidos Rapinantes"], "source": "Ameaças de Arton", "attributeBonuses": {"des": 1, "int": -1, "sab": 2}}, {"name": "Tabrachi", "attributes": "FOR +1, CON +2, CAR −1", "size": "Médio", "speed": "9m", "summary": "Povo-sapo saltador de língua comprida, ótimo em brejos, rios e fugas verticais.", "abilities": ["Batráquio", "Linguarudo", "Saltador"], "source": "Ameaças de Arton", "attributeBonuses": {"for": 1, "con": 2, "car": -1}}, {"name": "Tengu", "attributes": "DES +2, INT +1", "size": "Médio", "speed": "9m (voo curto)", "summary": "Povo-corvo ágil e esperto, de asas que desorientam e espírito travesso.", "abilities": ["Asas Desorientadoras", "Caminhante do Céu", "Espírito Corvino"], "source": "Ameaças de Arton", "attributeBonuses": {"des": 2, "int": 1}}, {"name": "Trog Anão", "attributes": "FOR +1, DES −1, CON +2, INT −1", "size": "Pequeno", "speed": "6m", "summary": "Trogs menores e ainda mais duros, quase anões na teimosia e na resistência.", "abilities": ["Mau Cheiro", "Mordida", "Quase Anão", "Sangue Frio"], "source": "Ameaças de Arton", "attributeBonuses": {"for": 1, "des": -1, "con": 2, "int": -1}}, {"name": "Velocis", "attributes": "DES +2, INT −1, SAB +1", "size": "Médio", "speed": "12m", "summary": "Povo-trovão velocista das planícies: corre entre espinheiros como se não existissem.", "abilities": ["Através de Espinheiros", "Sentidos Selvagens", "Velocista da Planície"], "source": "Ameaças de Arton", "attributeBonuses": {"des": 2, "int": -1, "sab": 1}}, {"name": "Voracis", "attributes": "DES +2, CON +1, INT −1", "size": "Médio", "speed": "12m", "summary": "Caçadoras velozes de garras afiadas, rainhas da selva em matilhas fêmeas.", "abilities": ["Garras", "Rainha da Selva", "Sentidos Selvagens"], "source": "Ameaças de Arton", "attributeBonuses": {"des": 2, "con": 1, "int": -1}}, {"name": "Yidishan", "attributes": "+1 em 3 atributos à escolha (exceto CAR), CAR −2", "size": "Médio", "speed": "9m", "summary": "Híbridos de carne e máquina, com peças metálicas substituindo partes do corpo.", "abilities": ["Híbrido Mecânico", "Natureza Orgânica", "Peças Metálicas"], "source": "Ameaças de Arton", "attributeBonuses": {"car": -2}}, {"name": "Moreau (Herança da Coruja)", "attributes": "SAB +1, +1 em 2 atributos à escolha", "size": "Médio", "speed": "9m", "summary": "Humanos com herança animal de coruja: traços, sentidos e instintos do animal somados à versatilidade humana.", "abilities": ["Espreitador", "Garras", "Sapiência"], "source": "Ameaças de Arton", "attributeBonuses": {"sab": 1}}, {"name": "Moreau (Herança da Hiena)", "attributes": "SAB +1, +1 em 2 atributos à escolha", "size": "Médio", "speed": "9m", "summary": "Humanos com herança animal de hiena: traços, sentidos e instintos do animal somados à versatilidade humana.", "abilities": ["Destemor", "Faro", "Mordida"], "source": "Ameaças de Arton", "attributeBonuses": {"sab": 1}}, {"name": "Moreau (Herança da Raposa)", "attributes": "INT +1, +1 em 2 atributos à escolha", "size": "Médio", "speed": "9m", "summary": "Humanos com herança animal de raposa: traços, sentidos e instintos do animal somados à versatilidade humana.", "abilities": ["Agarra-me se Puderes", "Esperteza Vulpina", "Faro"], "source": "Ameaças de Arton", "attributeBonuses": {"int": 1}}, {"name": "Moreau (Herança da Serpente)", "attributes": "INT +1, +1 em 2 atributos à escolha", "size": "Médio", "speed": "9m", "summary": "Humanos com herança animal de serpente: traços, sentidos e instintos do animal somados à versatilidade humana.", "abilities": ["Arborícola", "Constritor", "Instintos Traiçoeiros"], "source": "Ameaças de Arton", "attributeBonuses": {"int": 1}}, {"name": "Moreau (Herança do Búfalo)", "attributes": "FOR +1, +1 em 2 atributos à escolha", "size": "Médio", "speed": "9m", "summary": "Humanos com herança animal de búfalo: traços, sentidos e instintos do animal somados à versatilidade humana.", "abilities": ["Chifres", "Faro", "Marrada Impressionante"], "source": "Ameaças de Arton", "attributeBonuses": {"for": 1}}, {"name": "Moreau (Herança do Coelho)", "attributes": "DES +1, +1 em 2 atributos à escolha", "size": "Médio", "speed": "9m", "summary": "Humanos com herança animal de coelho: traços, sentidos e instintos do animal somados à versatilidade humana.", "abilities": ["Patas Ligeiras", "Pé de Coelho", "Senso de Preservação"], "source": "Ameaças de Arton", "attributeBonuses": {"des": 1}}, {"name": "Moreau (Herança do Crocodilo)", "attributes": "CON +1, +1 em 2 atributos à escolha", "size": "Médio", "speed": "9m", "summary": "Humanos com herança animal de crocodilo: traços, sentidos e instintos do animal somados à versatilidade humana.", "abilities": ["Mordida Poderosa", "Predador Aquático", "Surto Reptiliano"], "source": "Ameaças de Arton", "attributeBonuses": {"con": 1}}, {"name": "Moreau (Herança do Gato)", "attributes": "CAR +1, +1 em 2 atributos à escolha", "size": "Médio", "speed": "9m", "summary": "Humanos com herança animal de gato: traços, sentidos e instintos do animal somados à versatilidade humana.", "abilities": ["As Muitas Vidas de Um Gato", "Garras", "Sentidos Felinos"], "source": "Ameaças de Arton", "attributeBonuses": {"car": 1}}, {"name": "Moreau (Herança do Leão)", "attributes": "FOR +1, +1 em 2 atributos à escolha", "size": "Médio", "speed": "9m", "summary": "Humanos com herança animal de leão: traços, sentidos e instintos do animal somados à versatilidade humana.", "abilities": ["Mordida", "Rugido Imponente", "Sentidos da Realeza"], "source": "Ameaças de Arton", "attributeBonuses": {"for": 1}}, {"name": "Moreau (Herança do Lobo)", "attributes": "CAR +1, +1 em 2 atributos à escolha", "size": "Médio", "speed": "9m", "summary": "Humanos com herança animal de lobo: traços, sentidos e instintos do animal somados à versatilidade humana.", "abilities": ["Faro", "Mordida", "Táticas de Matilha"], "source": "Ameaças de Arton", "attributeBonuses": {"car": 1}}, {"name": "Moreau (Herança do Morcego)", "attributes": "DES +1, +1 em 2 atributos à escolha", "size": "Médio", "speed": "9m", "summary": "Humanos com herança animal de morcego: traços, sentidos e instintos do animal somados à versatilidade humana.", "abilities": ["Asas", "Criatura da Noite", "Ecolocalização"], "source": "Ameaças de Arton", "attributeBonuses": {"des": 1}}, {"name": "Moreau (Herança do Urso)", "attributes": "CON +1, +1 em 2 atributos à escolha", "size": "Médio", "speed": "9m", "summary": "Humanos com herança animal de urso: traços, sentidos e instintos do animal somados à versatilidade humana.", "abilities": ["Abraço de Urso", "Faro", "Mordida"], "source": "Ameaças de Arton", "attributeBonuses": {"con": 1}}, {"name": "Duende", "attributes": "+1 em 2 atributos à escolha", "size": "Pequeno", "speed": "9m", "summary": "Fadas caóticas e imprevisíveis: dons mágicos, tabu pessoal e aversão a ferro e sinos.", "abilities": ["Natureza", "Tamanho", "Dons", "Presentes de Magia e de Caos", "Aversão a Ferro", "Aversão a Sinos", "Tabu"], "source": "Heróis de Arton"}, {"name": "Eiradaan", "attributes": "FOR −1, SAB +2, CAR +1", "size": "Médio", "speed": "9m", "summary": "Elfos feéricos melancólicos, de magia instintiva e sentidos que enxergam o invisível.", "abilities": ["Essência Feérica", "Magia Instintiva", "Sentidos Místicos", "Canção da Melancolia"], "source": "Heróis de Arton", "attributeBonuses": {"for": -1, "sab": 2, "car": 1}}, {"name": "Galokk", "attributes": "FOR +1, CON +1, CAR −1, +1 em 1 atributo à escolha", "size": "Grande", "speed": "9m", "summary": "Meio-gigantes criados entre povos pequenos: força titânica e coração desajeitado.", "abilities": ["Força dos Titãs", "Meio-Gigante", "Infância entre os Pequenos"], "source": "Heróis de Arton", "attributeBonuses": {"for": 1, "con": 1, "car": -1}}, {"name": "Meio-Elfo", "attributes": "INT +1, +1 em 2 atributos à escolha (exceto CON)", "size": "Médio", "speed": "9m", "summary": "Entre humanos e elfos: ambição de um lado, sangue mágico do outro, pertencimento em nenhum.", "abilities": ["Ambição Herdada", "Entre Dois Mundos", "Sangue Élfico"], "source": "Heróis de Arton", "attributeBonuses": {"int": 1}}, {"name": "Sátiro", "attributes": "DES +1, SAB −1, CAR +2", "size": "Médio", "speed": "9m", "summary": "Festeiros feéricos de pernas de bode: música mágica, marra da e festa onde passam.", "abilities": ["Festeiro Feérico", "Instrumentista Mágico", "Marrada", "Pernas Caprinas"], "source": "Heróis de Arton", "attributeBonuses": {"des": 1, "sab": -1, "car": 2}}];
  origins = [{"name": "Acólito", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Cura treinada", "Religião treinada", "Vontade treinada", "Poder: Medicina", "Poder: Membro da Igreja", "Poder: Vontade de Ferro"], "items": "Símbolo sagrado, traje de sacerdote", "source": "Livro Básico"}, {"name": "Amigo dos Animais", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Adestramento treinada", "Cavalgar treinada", "Poder: Amigo Especial"], "items": "Um animal parceiro (cão, cavalo, pônei ou trobo)", "source": "Livro Básico"}, {"name": "Amnésico", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Poder: Lembranças Graduais"], "items": "Itens até T$ 500 aprovados pelo mestre, pista do passado", "source": "Livro Básico"}, {"name": "Aristocrata", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Diplomacia treinada", "Enganação treinada", "Nobreza treinada", "Poder: Comandar", "Poder: Sangue Azul"], "items": "Joia de família (T$ 300), traje da corte", "source": "Livro Básico"}, {"name": "Artesão", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Ofício treinada", "Vontade treinada", "Poder: Frutos do Trabalho", "Poder: Sortudo"], "items": "Instrumentos de ofício e item fabricável até T$ 50", "source": "Livro Básico"}, {"name": "Artista", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Atuação treinada", "Enganação treinada", "Poder: Atraente", "Poder: Dom Artístico", "Poder: Sortudo", "Poder: Torcida"], "items": "Estojo de disfarces ou instrumento musical", "source": "Livro Básico"}, {"name": "Assistente de Laboratório", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Ofício (alquimista) treinada", "Misticismo treinada", "Poder: Esse Cheiro", "Poder: Venefício", "Poder: um poder da Tormenta"], "items": "Instrumentos de alquimista", "source": "Livro Básico"}, {"name": "Batedor", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Furtividade treinada", "Percepção treinada", "Sobrevivência treinada", "Poder: À Prova de Tudo", "Poder: Estilo de Disparo", "Poder: Sentidos Aguçados"], "items": "Barraca, equipamento de viagem, arma à distância", "source": "Livro Básico"}, {"name": "Capanga", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Luta treinada", "Intimidação treinada", "Poder: Confissão", "Poder: um poder de combate"], "items": "Adereço da gangue, arma simples corpo a corpo", "source": "Livro Básico"}, {"name": "Charlatão", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Enganação treinada", "Jogatina treinada", "Poder: Alpinista Social", "Poder: Aparência Inofensiva", "Poder: Sortudo"], "items": "Estojo de disfarces, joia falsificada", "source": "Livro Básico"}, {"name": "Circense", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Acrobacia treinada", "Atuação treinada", "Reflexos treinada", "Poder: Acrobático", "Poder: Torcida", "Poder: Truque de Mágica"], "items": "Bolas de malabarismo", "source": "Livro Básico"}, {"name": "Criminoso", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Enganação treinada", "Furtividade treinada", "Ladinagem treinada", "Poder: Punguista", "Poder: Venefício"], "items": "Estojo de disfarces ou gazua", "source": "Livro Básico"}, {"name": "Curandeiro", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Cura treinada", "Vontade treinada", "Poder: Medicina", "Poder: Médico de Campo", "Poder: Venefício"], "items": "Bálsamo restaurador x2, maleta de medicamentos", "source": "Livro Básico"}, {"name": "Eremita", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Misticismo treinada", "Religião treinada", "Sobrevivência treinada", "Poder: Busca Interior", "Poder: Lobo Solitário"], "items": "Barraca, kit de medicamentos", "source": "Livro Básico"}, {"name": "Escravo", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Atletismo treinada", "Fortitude treinada", "Furtividade treinada", "Poder: Desejo de Liberdade", "Poder: Vitalidade"], "items": "Algemas, ferramenta pesada", "source": "Livro Básico"}, {"name": "Estudioso", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Conhecimento treinada", "Guerra treinada", "Misticismo treinada", "Poder: Aparência Inofensiva", "Poder: Palpite Fundamentado"], "items": "Coleção de livros", "source": "Livro Básico"}, {"name": "Fazendeiro", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Adestramento treinada", "Cavalgar treinada", "Ofício treinada", "Sobrevivência treinada", "Poder: Água no Feijão", "Poder: Ginete"], "items": "Carroça, ferramenta agrícola, rações, animal", "source": "Livro Básico"}, {"name": "Forasteiro", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Cavalgar treinada", "Pilotagem treinada", "Sobrevivência treinada", "Poder: Cultura Exótica", "Poder: Lobo Solitário"], "items": "Equipamento de viagem, instrumento exótico", "source": "Livro Básico"}, {"name": "Gladiador", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Atuação treinada", "Luta treinada", "Poder: Atraente", "Poder: Pão e Circo", "Poder: Torcida", "Poder: um poder de combate"], "items": "Arma marcial ou exótica", "source": "Livro Básico"}, {"name": "Guarda", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Investigação treinada", "Luta treinada", "Percepção treinada", "Poder: Detetive", "Poder: Investigador", "Poder: um poder de combate"], "items": "Apito, insígnia, arma marcial", "source": "Livro Básico"}, {"name": "Herdeiro", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Misticismo treinada", "Nobreza treinada", "Ofício treinada", "Poder: Comandar", "Poder: Herança"], "items": "Símbolo da herança", "source": "Livro Básico"}, {"name": "Herói Camponês", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Adestramento treinada", "Ofício treinada", "Poder: Coração Heroico", "Poder: Sortudo", "Poder: Surto Heroico", "Poder: Torcida"], "items": "Instrumentos de ofício ou arma simples", "source": "Livro Básico"}, {"name": "Marujo", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Atletismo treinada", "Jogatina treinada", "Pilotagem treinada", "Poder: Acrobático", "Poder: Passagem de Navio"], "items": "T$ 2d6, corda", "source": "Livro Básico"}, {"name": "Mateiro", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Atletismo treinada", "Furtividade treinada", "Sobrevivência treinada", "Poder: Lobo Solitário", "Poder: Sentidos Aguçados", "Poder: Vendedor de Carcaças"], "items": "Arco curto, barraca, flechas", "source": "Livro Básico"}, {"name": "Membro de Guilda", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Diplomacia treinada", "Enganação treinada", "Misticismo treinada", "Ofício treinada", "Poder: Foco em Perícia", "Poder: Rede de Contatos"], "items": "Gazua ou instrumentos de ofício", "source": "Livro Básico"}, {"name": "Mercador", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Diplomacia treinada", "Intuição treinada", "Ofício treinada", "Poder: Negociação", "Poder: Proficiência", "Poder: Sortudo"], "items": "Carroça, trobo, mercadorias (T$ 100)", "source": "Livro Básico"}, {"name": "Minerador", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Atletismo treinada", "Fortitude treinada", "Ofício (minerador) treinada", "Poder: Ataque Poderoso", "Poder: Escavador", "Poder: Sentidos Aguçados"], "items": "Gemas (T$ 100), picareta", "source": "Livro Básico"}, {"name": "Nômade", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Cavalgar treinada", "Pilotagem treinada", "Sobrevivência treinada", "Poder: Lobo Solitário", "Poder: Mochileiro", "Poder: Sentidos Aguçados"], "items": "Bordão, equipamento de viagem", "source": "Livro Básico"}, {"name": "Pivete", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Furtividade treinada", "Iniciativa treinada", "Ladinagem treinada", "Poder: Acrobático", "Poder: Aparência Inofensiva", "Poder: Quebra-Galho"], "items": "Gazua, traje de plebeu, animal urbano", "source": "Livro Básico"}, {"name": "Refugiado", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Fortitude treinada", "Reflexos treinada", "Vontade treinada", "Poder: Estoico", "Poder: Vontade de Ferro"], "items": "Item estrangeiro até T$ 100", "source": "Livro Básico"}, {"name": "Seguidor", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Adestramento treinada", "Ofício treinada", "Poder: Antigo Mestre", "Poder: Proficiência", "Poder: Surto Heroico"], "items": "Item do mestre até T$ 100", "source": "Livro Básico"}, {"name": "Selvagem", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Percepção treinada", "Reflexos treinada", "Sobrevivência treinada", "Poder: Lobo Solitário", "Poder: Vida Rústica", "Poder: Vitalidade"], "items": "Arma simples, animal de estimação", "source": "Livro Básico"}, {"name": "Soldado", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Fortitude treinada", "Guerra treinada", "Luta treinada", "Pontaria treinada", "Poder: Influência Militar", "Poder: um poder de combate"], "items": "Arma marcial, uniforme, insígnia", "source": "Livro Básico"}, {"name": "Taverneiro", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Diplomacia treinada", "Jogatina treinada", "Ofício (cozinheiro) treinada", "Poder: Gororoba", "Poder: Proficiência", "Poder: Vitalidade"], "items": "Panela, avental, caneca, utensílio de cozinha", "source": "Livro Básico"}, {"name": "Trabalhador", "summary": "Origem de Livro Básico: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Atletismo treinada", "Fortitude treinada", "Poder: Atlético", "Poder: Esforçado"], "items": "Ferramenta pesada", "source": "Livro Básico"}, {"name": "Bacharel", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Conhecimento treinada", "Diplomacia treinada", "Nobreza treinada"], "items": "Tabardo de Khalmyr, coleção de livros", "source": "Heróis de Arton"}, {"name": "Boticário", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Cura treinada", "Ofício (alquimista) treinada"], "items": "Bálsamo, instrumentos de alquimista, maleta", "source": "Heróis de Arton"}, {"name": "Caçador de Ratos", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Furtividade treinada", "Investigação treinada", "Sobrevivência treinada"], "items": "Clava, gato parceiro, T$ 50", "source": "Heróis de Arton"}, {"name": "Cão de Briga", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": [], "items": "Manoplas ou arma marcial", "source": "Heróis de Arton"}, {"name": "Carcereiro", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": [], "items": "Algemas, lampião, arma até T$ 500", "source": "Heróis de Arton"}, {"name": "Carpinteiro de Guilda", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Ofício (artesão) treinada"], "items": "Instrumentos de carpinteiro, arma de corte", "source": "Heróis de Arton"}, {"name": "Catador da Catástrofe", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Fortitude treinada", "Percepção treinada"], "items": "Dois equipamentos de aventura até T$ 150 cada", "source": "Heróis de Arton"}, {"name": "Chef Hynne", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Ofício (cozinheiro) treinada"], "items": "Cutelo, instrumentos de cozinheiro aprimorados", "source": "Heróis de Arton"}, {"name": "Cirurgião-Barbeiro", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Cura treinada", "Ofício (barbeiro) treinada"], "items": "Instrumentos de barbeiro, maleta de medicamentos", "source": "Heróis de Arton"}, {"name": "Citadino Abastado", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Nobreza treinada", "Ofício à escolha treinada"], "items": "Item até T$ 500", "source": "Heróis de Arton"}, {"name": "Cocheiro", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Adestramento treinada", "Pilotagem treinada"], "items": "Cavalo ou trobo, carroça", "source": "Heróis de Arton"}, {"name": "Construtor", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Fortitude treinada", "Ofício (pedreiro) treinada"], "items": "Instrumentos de pedreiro ou ferramenta pesada", "source": "Heróis de Arton"}, {"name": "Contrabandista", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Enganação treinada", "Ladinagem treinada"], "items": "Arma de fogo ou venenos até T$ 500", "source": "Heróis de Arton"}, {"name": "Coureiro", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Fortitude treinada", "Ofício (coureiro) treinada"], "items": "Faca de corte, instrumentos de coureiro, T$ 100 em alquímicos", "source": "Heróis de Arton"}, {"name": "Escriba", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Conhecimento treinada", "Ofício (escriba) treinada"], "items": "Instrumentos de escriba, coleção de livros", "source": "Heróis de Arton"}, {"name": "Espião", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Enganação treinada", "Ladinagem treinada"], "items": "Estojo de disfarces, gazua, luneta, cosméticos", "source": "Heróis de Arton"}, {"name": "Ferreiro Militar", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Ofício (armeiro) treinada"], "items": "Instrumentos de armeiro, martelo leve", "source": "Heróis de Arton"}, {"name": "Freira", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Cura treinada"], "items": "Maleta de medicamentos, manto eclesiástico, símbolo sagrado", "source": "Heróis de Arton"}, {"name": "Goradista", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Ofício (cozinheiro) treinada"], "items": "Instrumentos de cozinheiro, ingredientes", "source": "Heróis de Arton"}, {"name": "Insciente", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Sobrevivência treinada"], "items": "Arma simples ou ferramenta até T$ 100", "source": "Heróis de Arton"}, {"name": "Interrogador", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Intimidação treinada", "Investigação treinada"], "items": "Itens de antigas vítimas (T$ 100)", "source": "Heróis de Arton"}, {"name": "Ladrão de Túmulos", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Ladinagem treinada", "Sobrevivência treinada"], "items": "Pá, pé de cabra", "source": "Heróis de Arton"}, {"name": "Menestrel", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Atuação treinada"], "items": "Instrumento musical até T$ 35", "source": "Heróis de Arton"}, {"name": "Mensageiro", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": [], "items": "Cavalo com sela, mochila de aventureiro", "source": "Heróis de Arton"}, {"name": "Náufrago", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": [], "items": "Arco curto, flechas, bola com cara pintada", "source": "Heróis de Arton"}, {"name": "Padeiro", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Ofício (cozinheiro) treinada"], "items": "Instrumentos de cozinheiro, rolo de massa", "source": "Heróis de Arton"}, {"name": "Pedinte", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": [], "items": "Andrajos, bálsamo e essência de mana guardados", "source": "Heróis de Arton"}, {"name": "Pescador", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Ofício (pescador) treinada", "Sobrevivência treinada"], "items": "Instrumentos de pescador", "source": "Heróis de Arton"}, {"name": "Servo", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": ["Diplomacia treinada", "Ofício (serviçal) treinada"], "items": "Balde e vassoura, tabardo do patrono", "source": "Heróis de Arton"}, {"name": "Suporte de Tropas", "summary": "Origem de Heróis de Arton: escolha dois benefícios entre as perícias e poderes listados e comece com os itens dela. Conta a vida do personagem antes da aventura.", "benefits": [], "items": "Equipamento de viagem, instrumentos de ofício, maleta", "source": "Heróis de Arton"}];
  classes.forEach(function (c) { c.source = c.source || 'Livro Básico'; });
  classes.push(
    Object.assign(cls('Frade', 16, 4, 5, 'sab', ['Religião', 'Vontade'], 4,
      ['Atletismo', 'Conhecimento', 'Cura', 'Diplomacia', 'Fortitude', 'Intuição', 'Luta', 'Misticismo', 'Percepção', 'Sobrevivência'],
      'Devoto andarilho de Deuses de Arton: prega, cura e luta com o corpo e a fé, sem templo nem armadura pesada. Mistura de monge e clérigo de estrada.',
      [F(1, 'Devoto andarilho', 'Segue uma divindade e suas obrigações; poderes concedidos vêm da fé vivida na estrada.'),
       F(1, 'Magias divinas (frade)', 'Conjura magias divinas de cura, proteção e punição; círculos sobem com o nível.'),
       F(1, 'Punhos sagrados', 'Ataques desarmados e com bordão causam dano sério e podem gastar PM para efeitos sagrados.', 1),
       F(5, 'Prece de batalha', 'Gaste PM para abençoar aliados ou afastar mortos-vivos em área.', 2),
       F(20, 'Santo da estrada', 'Fé, corpo e magia no teto: por onde passa, o mal perde terreno.')],
      'Armas simples e bordão; armaduras leves.'), { source: 'Deuses de Arton' }),
    Object.assign(cls('Treinador', 16, 4, 4, '', ['Adestramento'], 4,
      ['Atletismo', 'Cavalgar', 'Cura', 'Fortitude', 'Furtividade', 'Iniciativa', 'Intuição', 'Luta', 'Percepção', 'Pontaria', 'Sobrevivência'],
      'Herói cujo maior poder tem quatro patas (ou asas, ou escamas): um parceiro animal que cresce, aprende truques e luta ao seu lado.',
      [F(1, 'Melhor amigo', 'Um parceiro animal que evolui com você: ganha truques, bônus e ações conforme seu nível.'),
       F(1, 'Comandos', 'Gaste PM para ordenar manobras ao parceiro: atacar, defender, farejar, distrair.', 1),
       F(5, 'Vínculo maior', 'Parceiro mais forte e comandos mais complexos; vocês agem como um só.'),
       F(20, 'Lenda de dois corações', 'Parceiro lendário: a dupla vira história contada em todo o Reinado.')],
      'Armas simples e marciais leves; armaduras leves e médias; escudos.'), { source: 'Heróis de Arton' }),
    Object.assign(cls('Ginete (variante do Treinador)', 16, 4, 4, '', ['Adestramento', 'Cavalgar'], 4,
      ['Atletismo', 'Fortitude', 'Guerra', 'Iniciativa', 'Intimidação', 'Luta', 'Percepção', 'Pontaria', 'Sobrevivência'],
      'Variante do treinador focada em montaria: o ápice da ligação entre cavaleiro e montaria, lutando como um corpo só.',
      [F(1, 'Montaria parceira', 'Sua montaria é seu parceiro: evolui com você e recebe seus comandos em combate.'),
       F(1, 'Cavalgar em batalha', 'Luta montado sem penalidades e protege a montaria com seu corpo/escudo.'),
       F(5, 'Investida conjunta', 'Gaste PM na investida montada para dano e controle extras.', 1),
       F(20, 'Um só coração', 'Cavaleiro e montaria lendários, inseparáveis em qualquer campo.')],
      'Armas simples e marciais; armaduras leves e médias; escudos.'), { source: 'Heróis de Arton' })
  );

  // ===== Auditoria Tormenta 20 (2026-12-23) =====
  // Camada de correção/detalhe sobre o catálogo acima, conferida contra
  // fontes públicas de regra (fichas oficiais de exemplo, tabelas de
  // classes/raças/origens e resumos de fãs). Números e nomes são fatos de
  // regra; todo o texto explicativo é resumo próprio deste projeto.
  // Onde o número exato não pôde ser confirmado, a descrição detalha
  // função, ação, custo e gatilho sem inventar valor, ou marca a entrada
  // como "catálogo CODEX" (definição da casa, não transcrição oficial).
  function byName(list) {
    var m = {};
    list.forEach(function (x) { m[x.name] = x; });
    return m;
  }
  function set(map, name, fields) {
    var x = map[name];
    if (!x) return null;
    Object.keys(fields).forEach(function (k) { x[k] = fields[k]; });
    return x;
  }
  function append(x, text) {
    if (x && text && (x.summary || '').indexOf(text.slice(0, 40)) < 0) {
      x.summary = (x.summary ? x.summary + ' ' : '') + text;
    }
  }
  var RC = byName(races), CC = byName(classes), OC = byName(origins),
    PC = byName(powers), SC = byName(spells), IC = byName(items),
    MC = byName(monsters), GC = byName(gods), UC = byName(rules);

  // ---- Classes: números, perícias fixas/à escolha, proficiências e
  // habilidades com ação/custo/efeito. Poder de classe: todo nível do
  // 2º ao 20º (pode trocar por poder geral cujos pré-requisitos cumpra).
  function classFix(name, fields, feats) {
    var c = set(CC, name, fields);
    if (!c) return;
    if (feats) {
      c.features = prog(name.replace(/ \(.*\)$/, ''),
        feats.map(function (f) { return F(f[0], f[1], f[2], f[3]); }));
    }
    var fixedTxt = (c.fixed || []).join(', ') +
      (c.fixedChoice ? (c.fixed.length ? ' e ' : '') +
        '1 entre ' + c.fixedChoice.join(' ou ') + ' (fixa, à escolha)' : '');
    append(c, 'PV ' + c.hp + ' + Constituição no 1º nível, +' + c.hpLevel +
      ' + Con por nível seguinte (mínimo 1 PV/nível). PM ' + c.pm +
      '/nível' + (c.key ? ' + ' + c.key.toUpperCase() +
        ' (atributo-chave) no total' : ' (sem somar atributo-chave)') +
      '. Perícias treinadas: ' + fixedTxt + ', mais ' + c.choose +
      ' da lista da classe (cada ponto de Inteligência dá 1 perícia ' +
      'treinada extra qualquer). Proficiências além do padrão (armas ' +
      'simples e armaduras leves): ' + (c.proficiencies || 'nenhuma') + '.');
  }
  classFix('Arcanista', { hp: 8, hpLevel: 2, pm: 6, key: 'int',
    fixed: ['Misticismo', 'Vontade'], choose: 1,
    list: ['Conhecimento', 'Iniciativa', 'Ofício', 'Percepção'],
    proficiencies: 'nenhuma' }, [
    [1, 'Caminho do arcanista', 'Escolha bruxo, feiticeiro ou mago. Bruxo conjura por um foco (sem ele, teste de Misticismo CD 20 + custo em PM da magia; se falhar, os PM são gastos mesmo assim; o foco tem RD 10 e PV iguais à metade dos seus). Feiticeiro conjura pelo sangue/linhagem e usa Carisma como atributo-chave. Mago estuda um grimório (1 hora de estudo para recuperar PM no descanso) e usa Inteligência. Nesta ficha o atributo-chave padrão é INT: feiticeiro deve trocar para CAR no campo de atributo-chave.'],
    [1, 'Magias arcanas', 'Começa com 3 magias arcanas de 1º círculo e aprende +1 magia a cada nível. Custo base por círculo: 1º = 1 PM, 2º = 3, 3º = 6, 4º = 10, 5º = 15. CD para resistir: 10 + metade do nível + atributo-chave. O total gasto numa magia (base + aprimoramentos) não passa seu nível na classe, salvo poderes que aumentem esse limite.'],
    [5, 'Magias de 2º círculo', 'Desbloqueia o 2º círculo arcano (ex.: Bola de Fogo, Invisibilidade, Velocidade, Dissipar Magia), custo base 3 PM.'],
    [9, 'Magias de 3º círculo', 'Desbloqueia o 3º círculo (ex.: Voo, Imobilizar, Tentáculos de Trevas), custo base 6 PM.'],
    [13, 'Magias de 4º círculo', 'Desbloqueia o 4º círculo, custo base 10 PM.'],
    [17, 'Magias de 5º círculo', 'Desbloqueia o 5º círculo (ex.: Teletransporte, Desejo), custo base 15 PM.'],
    [20, 'Alta arcana', 'Marco final: escolha um poder de arcanista de nível alto; a esta altura o limite de PM por magia e a reserva (6 PM/nível + chave) sustentam aprimoramentos pesados nas cenas decisivas.']]);
  classFix('Bárbaro', { hp: 24, hpLevel: 6, pm: 3, key: '',
    fixed: ['Fortitude', 'Luta'], choose: 4,
    list: ['Adestramento', 'Atletismo', 'Cavalgar', 'Iniciativa', 'Intimidação', 'Ofício', 'Percepção', 'Pontaria', 'Sobrevivência'],
    proficiencies: 'armas marciais e escudos' }, [
    [1, 'Fúria', 'Ação livre, 2 PM, duração cena: +2 em testes de ataque e rolagens de dano corpo a corpo. Em fúria você não faz ações que exijam calma ou concentração (ex.: Furtividade, conjurar magias). Pode encerrar a fúria quando quiser; os PM não voltam.', 2],
    [2, 'Instinto selvagem', 'Reflexos de predador: bônus em Iniciativa e Percepção e dificuldade maior para ser pego desprevenido (valor exato conforme a tabela da classe no livro).'],
    [5, 'Fúria maior (poderes)', 'Poderes de bárbaro aprofundam a fúria: mais dano, redução de dano, resistência a medo/veneno e feitos de força bruta, sempre pagando o PM indicado em cada poder.'],
    [20, 'Fúria titânica', 'Marco final: poder de bárbaro de nível alto; com 24 PV iniciais e +6/nível, é o maior tanque de PV do jogo.']]);
  classFix('Bardo', { hp: 12, hpLevel: 3, pm: 4, key: 'car',
    fixed: ['Atuação', 'Reflexos'], choose: 6,
    list: ['Acrobacia', 'Cavalgar', 'Conhecimento', 'Diplomacia', 'Enganação', 'Furtividade', 'Iniciativa', 'Intuição', 'Investigação', 'Jogatina', 'Ladinagem', 'Luta', 'Misticismo', 'Nobreza', 'Percepção', 'Pontaria', 'Religião', 'Vontade'],
    proficiencies: 'armas marciais' }, [
    [1, 'Inspiração', 'Ação padrão, 1 PM: aliados em alcance curto (9m) que possam ouvi-lo recebem +1 em testes de ataque, rolagens de dano e testes de perícia até o fim da cena. O bônus sobe para +2 no 5º nível, +3 no 9º, +4 no 13º e +5 no 17º. Poderes de bardo criam usos novos (curar moral, assustar, acelerar).', 1],
    [1, 'Magias arcanas (bardo)', 'Conjura magias arcanas de 3 escolas à escolha: começa com 2 magias de 1º círculo e aprende +1 em cada nível par. Círculos novos: 2º no 6º nível, 3º no 10º, 4º no 14º (não chega ao 5º). Atributo-chave: Carisma; CD = 10 + metade do nível + CAR.'],
    [2, 'Eclético', 'Quando faz um teste de perícia em que não é treinado, pode gastar 1 PM para receber os benefícios de treinado naquele teste (inclusive usar perícia só treinada e somar o bônus de treino).', 1],
    [20, 'Artista completo', 'Marco final: inspiração e repertório no auge; escolha um poder de bardo de nível alto.']]);
  classFix('Bucaneiro', { hp: 16, hpLevel: 4, pm: 3, key: '',
    fixed: ['Reflexos'], fixedChoice: ['Luta', 'Pontaria'], choose: 4,
    list: ['Acrobacia', 'Atletismo', 'Atuação', 'Enganação', 'Fortitude', 'Furtividade', 'Iniciativa', 'Intimidação', 'Jogatina', 'Luta', 'Ofício', 'Percepção', 'Pilotagem', 'Pontaria'],
    proficiencies: 'armas marciais' }, [
    [1, 'Audácia', 'Quando faz um teste de perícia (exceto testes de ataque), pode gastar 2 PM para somar seu Carisma ao teste.', 2],
    [1, 'Insolência', 'Some seu Carisma na Defesa, limitado pelo seu nível. Exige liberdade de movimentos: não funciona de armadura pesada nem na condição imóvel.'],
    [2, 'Evasão', 'Se um efeito permite teste de Reflexos para reduzir o dano à metade e você passa no teste, não sofre dano algum.'],
    [3, 'Esquiva sagaz +1', '+1 na Defesa. Sobe para +2 no 7º nível, +3 no 11º, +4 no 15º e +5 no 19º.'],
    [5, 'Panache', 'Sempre que acerta um crítico em combate ou reduz um inimigo a 0 PV, recupera 1 PM.'],
    [10, 'Evasão aprimorada', 'Contra efeito com Reflexos para metade: sucesso = nenhum dano; falha = metade do dano.'],
    [20, 'Sorte de Nimb', 'Marco final: poder de bucaneiro de nível alto, com a sorte virando recurso de cena.']]);
  classFix('Caçador', { hp: 16, hpLevel: 4, pm: 4, key: '',
    fixed: ['Sobrevivência'], fixedChoice: ['Luta', 'Pontaria'], choose: 6,
    list: ['Adestramento', 'Atletismo', 'Cavalgar', 'Cura', 'Fortitude', 'Furtividade', 'Iniciativa', 'Investigação', 'Luta', 'Ofício', 'Percepção', 'Pontaria', 'Reflexos'],
    proficiencies: 'armas marciais e escudos' }, [
    [1, 'Marca da presa', 'Ação de movimento, 1 PM: analise uma criatura em alcance curto (9m) e marque-a como presa. Você recebe bônus de ataque e dano contra ela e para rastreá-la, até ela cair ou você trocar de marca (valores crescem com poderes de caçador).', 1],
    [1, 'Rastreador', 'Especialista em seguir rastros, achar água/comida e ler o terreno: bônus em Sobrevivência e Percepção para rastrear e evitar perigos naturais, e pode guiar o grupo sem se perder em terreno conhecido.'],
    [20, 'Mestre caçador', 'Marca a presa como ação livre. Gastando 5 PM, sua margem de ameaça contra a presa aumenta em +2; ao reduzir a presa a 0 PV, recupera 5 PM.', 5]]);
  classFix('Cavaleiro', { hp: 20, hpLevel: 5, pm: 3, key: '',
    fixed: ['Fortitude', 'Luta'], choose: 2,
    list: ['Adestramento', 'Atletismo', 'Cavalgar', 'Diplomacia', 'Guerra', 'Iniciativa', 'Intimidação', 'Nobreza', 'Percepção', 'Vontade'],
    proficiencies: 'armas marciais, armaduras pesadas e escudos' }, [
    [1, 'Código de honra', 'Segue um código (honra, ordem, senhor ou causa). Quebrá-lo custa os benefícios de cavaleiro (inclusive PM) até se redimir conforme o mestre; em troca, a reputação de honra abre portas e sustenta os poderes de postura.'],
    [1, 'Baluarte', 'Ação de movimento, 1 PM: assuma postura defensiva até o fim da cena, com bônus de Defesa e de testes de resistência e proteção a aliados adjacentes conforme os poderes de baluarte escolhidos. Armadura pesada não soma Destreza na Defesa e reduz o deslocamento em 3m.', 1],
    [20, 'Campeão lendário', 'Marco final: poder de cavaleiro de nível alto; baluarte e código no auge.']]);
  classFix('Clérigo', { hp: 16, hpLevel: 4, pm: 5, key: 'sab',
    fixed: ['Religião', 'Vontade'], choose: 2,
    list: ['Conhecimento', 'Cura', 'Diplomacia', 'Fortitude', 'Iniciativa', 'Intuição', 'Luta', 'Misticismo', 'Nobreza', 'Ofício', 'Percepção'],
    proficiencies: 'escudos (e a arma favorita da divindade via poder concedido)' }, [
    [1, 'Devoto', 'Escolha uma divindade: você recebe 2 poderes concedidos dela e deve seguir suas obrigações e proibições; violá-las pode suspender poderes e magias até a expiação.'],
    [1, 'Magias divinas', 'Começa com 3 magias divinas de 1º círculo e aprende +1 a cada nível. Círculos novos: 2º no 5º nível, 3º no 9º, 4º no 13º, 5º no 17º. Atributo-chave: Sabedoria; CD = 10 + metade do nível + SAB. Custo base: 1/3/6/10/15 PM por círculo.'],
    [1, 'Missa', 'Rito diário da fé (cerca de 1 hora de prece/celebração) ligado à recuperação de PM e à vida do templo; sem cumprir as obrigações, a fé cobra.'],
    [20, 'Avatar da fé', 'Marco final: poder de clérigo de nível alto; a divindade age através de você nas cenas decisivas.']]);
  classFix('Druida', { hp: 16, hpLevel: 4, pm: 4, key: 'sab',
    fixed: ['Sobrevivência', 'Vontade'], choose: 4,
    list: ['Adestramento', 'Atletismo', 'Cavalgar', 'Conhecimento', 'Cura', 'Fortitude', 'Iniciativa', 'Intuição', 'Luta', 'Misticismo', 'Ofício', 'Percepção', 'Religião'],
    proficiencies: 'escudos' }, [
    [1, 'Devoto da natureza', 'Segue o equilíbrio natural (Allihanna, Oceano ou a própria natureza, conforme a mesa): recebe poderes concedidos e obrigações ligadas a proteger o mundo selvagem.'],
    [1, 'Empatia selvagem', 'Comunica-se com animais e pode acalmar feras com testes sociais adaptados (Adestramento/Diplomacia contra a vontade do animal, a critério do mestre).'],
    [1, 'Magias divinas (druida)', 'Conjura magias divinas de 3 escolas à escolha: começa com 2 magias de 1º círculo e aprende +1 em cada nível par. Círculos novos: 2º no 6º nível, 3º no 10º, 4º no 14º (não chega ao 5º). Atributo-chave: Sabedoria.'],
    [5, 'Forma selvagem (poderes)', 'Poderes de druida permitem assumir forma animal gastando PM, ganhando sentidos, deslocamento e ataques da fera enquanto durar a forma.', 2],
    [20, 'Guardião primordial', 'Marco final: poder de druida de nível alto; formas, clima e feras em escala lendária.']]);
  classFix('Guerreiro', { hp: 20, hpLevel: 5, pm: 3, key: '',
    fixed: ['Fortitude'], fixedChoice: ['Luta', 'Pontaria'], choose: 2,
    list: ['Adestramento', 'Atletismo', 'Cavalgar', 'Guerra', 'Iniciativa', 'Intimidação', 'Luta', 'Ofício', 'Percepção', 'Pontaria', 'Reflexos'],
    proficiencies: 'armas marciais, armaduras pesadas e escudos' }, [
    [1, 'Ataque especial', 'Ao fazer um ataque, gaste 1 PM para receber +4 no teste de ataque ou +4 na rolagem de dano daquele golpe (declare antes de rolar). Poderes de guerreiro permitem investir mais PM e adicionar efeitos (área, manobras, condições).', 1],
    [6, 'Ataque extra', 'Uma vez por rodada, gaste 2 PM para fazer um ataque adicional com a mesma arma.', 2],
    [20, 'Campeão', 'Marco final: seus ataques causam dano aumentado e você escolhe um poder de guerreiro de nível alto.']]);
  classFix('Inventor', { hp: 12, hpLevel: 3, pm: 4, key: '',
    fixed: ['Ofício', 'Vontade'], choose: 4,
    list: ['Conhecimento', 'Cura', 'Diplomacia', 'Fortitude', 'Iniciativa', 'Investigação', 'Luta', 'Misticismo', 'Ofício', 'Percepção', 'Pilotagem', 'Pontaria'],
    proficiencies: 'nenhuma (armas de fogo e marciais vêm de poderes como Balística/Armeiro)' }, [
    [1, 'Engenhosidade', 'Quando faz um teste de perícia, pode gastar 2 PM para somar sua Inteligência ao teste. Não funciona em testes de ataque. O inventor NÃO conjura magias pela classe: PM é 4/nível sem somar atributo-chave.', 2],
    [1, 'Protótipo', 'Começa o jogo com um item superior ou com 10 itens alquímicos, com preço total de até T$ 500.'],
    [20, 'Obra-prima', 'Marco final: a invenção definitiva; escolha um poder de inventor de nível alto.']]);
  classFix('Ladino', { hp: 12, hpLevel: 3, pm: 4, key: '',
    fixed: ['Ladinagem', 'Reflexos'], choose: 8,
    list: ['Acrobacia', 'Atletismo', 'Atuação', 'Cavalgar', 'Conhecimento', 'Diplomacia', 'Enganação', 'Furtividade', 'Iniciativa', 'Intimidação', 'Intuição', 'Investigação', 'Jogatina', 'Luta', 'Nobreza', 'Ofício', 'Percepção', 'Pontaria'],
    proficiencies: 'armas marciais' }, [
    [1, 'Ataque furtivo', 'Uma vez por rodada, ao acertar um alvo desprevenido ou flanqueado, cause +1d6 de dano. O dano extra sobe +1d6 em cada nível ímpar (2d6 no 3º, 3d6 no 5º, até 10d6 no 19º).'],
    [1, 'Especialista', 'Escolha perícias de foco (ligadas à sua Inteligência): gastando 1 PM, role novamente um teste dessas perícias e fique com o melhor resultado.', 1],
    [2, 'Evasão', 'Se um efeito permite teste de Reflexos para reduzir o dano à metade e você passa no teste, não sofre dano algum.'],
    [10, 'Evasão aprimorada', 'Contra efeito com Reflexos para metade: sucesso = nenhum dano; falha = metade do dano.'],
    [20, 'Sombra lendária', 'Marco final: poder de ladino de nível alto; furtivo e perícias no teto.']]);
  classFix('Lutador', { hp: 20, hpLevel: 5, pm: 3, key: '',
    fixed: ['Fortitude', 'Luta'], choose: 4,
    list: ['Acrobacia', 'Adestramento', 'Atletismo', 'Cavalgar', 'Enganação', 'Furtividade', 'Iniciativa', 'Intimidação', 'Ofício', 'Percepção', 'Pontaria', 'Reflexos'],
    proficiencies: 'nenhuma extra confirmada neste catálogo (vale o padrão: armas simples e armaduras leves) — confira no livro' }, [
    [1, 'Briga', 'Seus ataques desarmados causam 1d6 de dano de impacto (não contam como arma improvisada) e o dano sobe por patamar de nível conforme a tabela da classe. Pode usar Destreza nos ataques desarmados conforme os poderes escolhidos.'],
    [1, 'Golpe relâmpago', 'Gaste 1 PM para fazer um ataque desarmado adicional na rodada.', 1],
    [2, 'Casca grossa', 'Some sua Constituição na Defesa (limitado pelo nível) enquanto não usar armadura pesada: o corpo treinado é a armadura.'],
    [20, 'Punho lendário', 'Marco final: poder de lutador de nível alto; dano desarmado e técnicas no teto.']]);
  classFix('Nobre', { hp: 16, hpLevel: 4, pm: 4, key: '',
    fixed: ['Vontade'], fixedChoice: ['Diplomacia', 'Intimidação'], choose: 4,
    list: ['Cavalgar', 'Conhecimento', 'Diplomacia', 'Enganação', 'Guerra', 'Iniciativa', 'Intimidação', 'Intuição', 'Investigação', 'Jogatina', 'Luta', 'Nobreza', 'Ofício', 'Percepção', 'Pontaria'],
    proficiencies: 'armas marciais e escudos' }, [
    [1, 'Autoconfiança', 'Use seu Carisma no lugar da Destreza na Defesa.'],
    [1, 'Orgulho', 'Quando faz um teste de perícia, pode gastar uma quantidade de PM à escolha (limitado pelo nível e pelo seu Carisma): para cada PM, +2 no teste.', 1],
    [1, 'Palavras afiadas', 'Ação padrão, 1 PM: faça um teste de Diplomacia ou Intimidação oposto à Vontade de uma criatura em alcance curto (9m) que possa ouvi-lo; se vencer, ela fica abalada até o fim da cena.', 1],
    [20, 'Soberano', 'Marco final: poder de nobre de nível alto; autoridade que move cortes e exércitos.']]);
  classFix('Paladino', { hp: 20, hpLevel: 5, pm: 3, key: 'car',
    fixed: ['Luta', 'Vontade'], choose: 2,
    list: ['Adestramento', 'Atletismo', 'Cavalgar', 'Cura', 'Diplomacia', 'Fortitude', 'Guerra', 'Iniciativa', 'Intuição', 'Nobreza', 'Percepção', 'Religião'],
    proficiencies: 'armas marciais, armaduras pesadas e escudos' }, [
    [1, 'Abençoado', 'Devoto de uma divindade do bem/ordem (ex.: Azgher, Khalmyr, Lena, Lin-Wu, Marah, Tanna-Toh, Thyatis, Valkaria): recebe poderes concedidos, soma o Carisma no total de PM e segue o Código do Herói. Quebrar o código faz perder os PM até o dia seguinte. O paladino não conjura magias de classe: o CAR no PM vem da bênção, não de lista de magias.'],
    [1, 'Golpe divino', 'Ao atacar, gaste 2 PM: some seu Carisma no teste de ataque e cause +1d8 de dano de luz. A cada 4 níveis, pode gastar +1 PM para +1d8 de dano adicional.', 2],
    [2, 'Cura pelas mãos', 'Ação de movimento, 1 PM: toque uma criatura e cure 1d8+1 PV. A cada 4 níveis, pode gastar +1 PM para curar +1d8+1 adicionais. Contra morto-vivo, o toque causa dano de luz com um ataque desarmado.', 1],
    [5, 'Aura sagrada (poder)', 'Poder de paladino: gaste 1 PM para gerar aura de alcance curto (9m) que soma seu Carisma nos testes de resistência de aliados; manter custa 1 PM por turno.', 1],
    [20, 'Campeão divino', 'Marco final: poder de paladino de nível alto; golpe, aura e presença no teto.']]);
  classFix('Frade', { hp: 12, hpLevel: 3, pm: 6, key: 'sab',
    fixed: ['Religião', 'Vontade'], choose: 4,
    list: ['Adestramento', 'Atuação', 'Conhecimento', 'Cura', 'Diplomacia', 'Fortitude', 'Guerra', 'Iniciativa', 'Intimidação', 'Intuição', 'Investigação', 'Misticismo', 'Nobreza', 'Ofício', 'Percepção'],
    proficiencies: 'nenhuma' }, [
    [1, 'Devoto', 'Devoto andarilho de uma divindade (Deuses de Arton): recebe 2 poderes concedidos e segue as obrigações da fé vivendo na estrada, sem templo fixo.'],
    [1, 'Magias divinas (frade)', 'Começa com 3 magias divinas de 1º círculo e aprende +1 a cada nível. Círculos novos: 2º no 5º nível, 3º no 9º, 4º no 13º, 5º no 17º. Atributo-chave: Sabedoria; CD = 10 + metade do nível + SAB.'],
    [2, 'Versiculário', 'Seu livro de versículos/preces é o foco da fé: recurso para rituais, pregações e poderes de frade que citam versículos.'],
    [20, 'Santo da estrada', 'Marco final: poder de frade de nível alto; fé, corpo e magia no teto.']]);
  classFix('Treinador', { hp: 12, hpLevel: 3, pm: 4, key: '',
    fixed: ['Adestramento', 'Vontade'], choose: 4,
    list: ['Atletismo', 'Cavalgar', 'Diplomacia', 'Guerra', 'Iniciativa', 'Intimidação', 'Intuição', 'Luta', 'Ofício', 'Percepção', 'Pontaria', 'Reflexos', 'Religião', 'Sobrevivência'],
    proficiencies: 'nenhuma' }, [
    [1, 'Melhor amigo', 'Um parceiro animal que evolui com você e aprende truques. Ficha base do amigo: PV 16 + Constituição dele, +4 PV por nível seu; não tem PM próprios (usa os seus); Defesa = 10 + Destreza dele + seu Carisma + metade do seu nível.'],
    [1, 'Direcionar', 'Quando seu melhor amigo em alcance curto (9m) faz um teste, você pode gastar 2 PM para somar seu Carisma ao teste dele.', 2],
    [2, 'Domar criatura', 'Ação de movimento, 1 PM: teste de Adestramento oposto à Vontade de uma criatura não inteligente em alcance curto; se vencer, ela sofre 2d8 de dano psíquico não letal (escala com o nível) e pode ser domada conforme a cena.', 1],
    [20, 'Lenda de dois corações', 'Marco final: poder de treinador de nível alto; a dupla vira lenda.']]);
  classFix('Ginete (variante do Treinador)', { hp: 16, hpLevel: 4, pm: 4,
    key: '', fixed: ['Cavalgar', 'Reflexos'], choose: 2,
    list: ['Adestramento', 'Atletismo', 'Diplomacia', 'Fortitude', 'Guerra', 'Iniciativa', 'Luta', 'Ofício', 'Percepção', 'Sobrevivência'],
    proficiencies: 'armas marciais e escudos' }, [
    [1, 'Direcionar', 'Quando sua montaria em alcance curto (9m) faz um teste, você pode gastar 2 PM para somar seu Carisma ao teste dela.', 2],
    [1, 'Montaria', 'Sua montaria é seu melhor amigo (mesmas regras do treinador) e começa com 2 truques.'],
    [1, 'Ginete', 'Você passa automaticamente em testes de Cavalgar para não cair da montaria ao sofrer dano e não sofre penalidade para atacar à distância ou conjurar montado.'],
    [2, 'Dois como um', 'Você e a montaria agem em sincronia: comandos e movimento coordenados em combate montado.'],
    [5, 'Investida e especialização', 'Pode continuar o movimento após uma investida montada; gastando 2 PM, investe em terreno difícil sem penalidade de Defesa. Escolha uma especialização (ex.: Equestre dos Horizontes ou Treino Intensivo — este dá +4 PV/nível, RD 5 e 1 truque extra ao amigo).', 2],
    [8, 'Investida destruidora', 'Gaste 2 PM numa investida montada para causar +2d8 de dano.', 2],
    [10, 'Trabalho coordenado', 'Você e a montaria combinam ações: benefícios de coordenação em ataques e manobras montadas.'],
    [20, 'Um só coração', 'Marco final: poder de ginete de nível alto; cavaleiro e montaria inseparáveis.']]);

  // ---- Raças: habilidades com função, ação, custo e números onde
  // confirmados. Tamanho Pequeno: +2 em Furtividade, −2 em manobras.
  // Grande: −2 em Furtividade, +2 em manobras e alcance maior.
  var ABIL = {
    'Versátil': 'Versátil: treinado em duas perícias quaisquer; pode trocar uma delas por um poder geral cujos pré-requisitos cumpra.',
    'Conhecimento das Rochas': 'Conhecimento das Rochas: visão no escuro e +2 em Percepção e Sobrevivência no subterrâneo (notar armadilhas, passagens e perigos de pedra).',
    'Devagar e Sempre': 'Devagar e Sempre: deslocamento 6m, mas não é reduzido por armadura pesada nem por carga.',
    'Duro como Pedra': 'Duro como Pedra: corpo de montanha — resistência a dano e a efeitos que derrubam/empurram (valor exato no livro; anote na ficha).',
    'Tradição de Heredrimm': 'Tradição de Heredrimm: proficiência com armas tradicionais anãs (machados e martelos) e afinidade com Ofício de pedra/metal.',
    'Amiga das Plantas': 'Amiga das Plantas: comunicação simples com plantas e facilidade para lidar com flora (não é conversa completa: impressões e pedidos simples).',
    'Armadura de Allihanna': 'Armadura de Allihanna: ação de movimento, 1 PM: casca e cipós cobrem o corpo e dão +2 na Defesa até o fim da cena.',
    'Empatia Selvagem': 'Empatia Selvagem: comunica-se com animais e pode acalmar feras com testes sociais adaptados.',
    'Graça de Glórienn': 'Graça de Glórienn: deslocamento 12m, leveza feérica ao se mover.',
    'Sangue Mágico': 'Sangue Mágico: +1 PM por nível (some no bônus de PM da ficha).',
    'Sentidos Élficos': 'Sentidos Élficos: visão na penumbra e +2 em Misticismo e Percepção.',
    'Engenhoso': 'Engenhoso: não sofre penalidade por falta de ferramentas em testes de perícia que as exigiriam (improvisa com o que tiver).',
    'Espelunqueiro': 'Espelunqueiro: visão no escuro e costume de cavernas/esgotos — bônus para se orientar e escalar no subterrâneo.',
    'Peste Esguia': 'Peste Esguia: tamanho Pequeno (+2 em Furtividade, −2 em manobras) sem perder deslocamento (9m).',
    'Rato das Ruas': 'Rato das Ruas: +2 em Fortitude e sua recuperação de PV/PM por descanso nunca é inferior ao seu nível.',
    'Arremessador': 'Arremessador: bônus em ataques e dano com armas de arremesso e funda (a pedra do hynne sempre acha o alvo).',
    'Pequeno e Rechonchudo': 'Pequeno e Rechonchudo: tamanho Pequeno (+2 em Furtividade, −2 em manobras) e corpo difícil de acertar/agarrar.',
    'Sorte Salvadora': 'Sorte Salvadora: gastando PM, role novamente um teste recém-feito e fique com o melhor resultado (limite de uso conforme o livro).',
    'Híbrido': 'Híbrido: conta como humano e como gnomo para pré-requisitos e efeitos que dependam de raça.',
    'Engenhosidade': 'Engenhosidade: quando faz um teste de perícia, pode gastar 2 PM para somar sua Inteligência ao teste (não funciona em testes de ataque).',
    'Ossos Frágeis': 'Ossos Frágeis: sofre 1 ponto de dano adicional por dado de dano de impacto.',
    'Vanguardista': 'Vanguardista: proficiência com armas de fogo.',
    'Cria da Tormenta': 'Cria da Tormenta: seu tipo é monstro e você recebe +5 em testes de resistência contra efeitos de lefeu e da Tormenta; escolha poderes de tormenta conforme a raça/classe permitir.',
    'Deformidade': 'Deformidade: um traço físico marcante da corrupção (chifres, olhos, pele, membros) — bônus social com quem teme a Tormenta, penalidade com quem a odeia; combine o traço com o mestre.',
    'Cria de Megalokk': 'Cria de Megalokk: descendente do deus dos monstros; presença bestial que impõe respeito/medo a feras e gente.',
    'Natureza Venenosa': 'Natureza Venenosa: serpentes e veneno no sangue — resistência a venenos e mordida/picada venenosa conforme o livro (Fortitude para resistir).',
    'Olhar Atordoante': 'Olhar Atordoante: gastando PM, encare uma criatura em alcance curto: ela testa Fortitude (CD = 10 + metade do nível + CAR) ou fica atordoada por 1 rodada. Custo exato conforme o livro.',
    'Chifres': 'Chifres: arma natural corpo a corpo, dano 1d6, crítico x2, perfuração; soma Força no ataque (Luta) e no dano. Em investida, é a arma clássica do minotauro.',
    'Couro Rígido': 'Couro Rígido: pele grossa que dá bônus de Defesa natural/redução de dano (valor exato no livro).',
    'Faro': 'Faro: sente cheiros a distância — bônus em Percepção/Sobrevivência para rastrear e notar criaturas escondidas pelo odor.',
    'Medo de Altura': 'Medo de Altura: penalidade em testes (e desconforto real) em lugares altos ou ao voar; o mestre pode cobrar testes de Vontade em penhascos e torres.',
    'Armadura Óssea': 'Armadura Óssea: redução de dano de corte, frio e perfuração 5.',
    'Memória Póstuma': 'Memória Póstuma: lembranças da vida anterior rendem uma perícia treinada ou poder ligado ao que você foi (combine com o mestre).',
    'Natureza Esquelética': 'Natureza Esquelética: visão no escuro; imune a veneno, doença, sono e efeitos que só afetam seres vivos; magias de cura causam dano em você em vez de curar.',
    'Preço da Não Vida': 'Preço da Não Vida: para recuperar PV/PM por descanso, precisa passar 8 horas sob as estrelas ou no subterrâneo; condições boas/ruins de descanso não afetam você.',
    'Desejos': 'Desejos: 1 vez por dia, lance uma magia que você conhece sem gastar PM, se alguém tiver pedido aquilo desde o seu último turno. Se sua classe não concede magias, aprenda 1 magia de 1º círculo para usar assim.',
    'Resistência Elemental': 'Resistência Elemental: resistência 10 a um elemento ligado ao seu ancestral (fogo, frio, eletricidade ou ácido — escolha na criação).',
    'Tatuagem Mística': 'Tatuagem Mística: ação livre, 1 PM: +2 em Carisma e em testes de perícias de Carisma até o fim do turno.',
    'Canção dos Mares': 'Canção dos Mares: pode lançar Amedrontar e Despedaçar como magias (atributo-chave Carisma, pagando o PM normal); se aprender essas magias pela classe, o custo delas cai em 1 PM.',
    'Mestre do Tridente': 'Mestre do Tridente: proficiência e bônus com tridente, a arma do povo do mar.',
    'Transformação Anfíbia': 'Transformação Anfíbia: na água, ganha cauda, deslocamento de natação e respiração aquática; em terra, pernas normais.',
    'Asas de Borboleta': 'Asas de Borboleta: voo com deslocamento 6m (tamanho Pequeno: +2 em Furtividade, −2 em manobras).',
    'Espírito da Natureza': 'Espírito da Natureza: visão na penumbra e pode falar com animais livremente.',
    'Magia das Fadas': 'Magia das Fadas: pode lançar duas magias entre Criar Ilusão, Enfeitiçar, Luz e Sono (como magias arcanas, atributo-chave Carisma, pagando o PM normal).',
    'Herança Divina': 'Herança Divina: sangue de outro plano — resistência a um tipo de dano e afinidade com o plano ancestral (luz para aggelus, trevas para sulfure; valores no livro).',
    'Luz Sagrada': 'Luz Sagrada: gastando PM, emana luz e fere criaturas das trevas/mortos-vivos em alcance curto (resistência conforme o livro).',
    'Sombras Profanas': 'Sombras Profanas: gastando PM, envolve-se em trevas e fere com dano de trevas em alcance curto (resistência conforme o livro).',
    'Mau Cheiro': 'Mau Cheiro: criaturas adjacentes testam Fortitude (CD = 10 + metade do nível + CON) ou ficam enjoadas enquanto permanecerem perto de você.',
    'Mordida': 'Mordida: arma natural corpo a corpo (Luta + Força), dano de perfuração conforme o tamanho (em geral 1d6 para Médio), crítico x2.',
    'Reptiliano': 'Reptiliano: escamas dão bônus de Defesa natural e você prende a respiração por muito tempo (minutos, não rodadas).',
    'Sangue Frio': 'Sangue Frio: penalidade em testes e deslocamento em frio intenso; calor e sol recarregam você.'
  };
  function abilFallback(name) {
    if (/^Faro/.test(name)) return name + ': sente cheiros a distância — bônus em Percepção/Sobrevivência para rastrear e notar criaturas escondidas.';
    if (/Mordida|Garras|Cascos|Cauda|Chifres|Marrada|Abraço/.test(name)) return name + ': arma natural corpo a corpo (Luta + Força, crítico x2; dano conforme o tamanho — em geral 1d6 para Médio, 1d8 para Grande).';
    if (/Asas|Voo|Senhor dos Céus|Caminhante do Céu/.test(name)) return name + ': deslocamento de voo (veja o deslocamento da raça); voar exige espaço e não funciona sobrecarregado.';
    if (/Visão|Olhos|Sentidos|Ecolocalização|Espírito Corvino/.test(name)) return name + ': sentidos especiais (visão no escuro/na penumbra ou bônus em Percepção) conforme o livro da raça.';
    if (/Regeneração|Cura/.test(name)) return name + ': recupera PV ao longo do tempo ou com gatilho próprio (valor e limite no livro; fogo/ácido costumam bloquear regeneração).';
    if (/Carapaça|Couraça|Couro|Paquidérmico|Pele/.test(name)) return name + ': proteção natural — bônus de Defesa ou redução de dano (valor exato no livro).';
    if (/Medo|Terror|Rugido|Grito|Presença/.test(name)) return name + ': presença que assusta — criaturas em alcance curto testam Vontade (CD = 10 + metade do nível + CAR) ou ficam abaladas/apavoradas.';
    if (/Magia|Presença Arcana|Bênção|Herança|Dons|Presentes/.test(name)) return name + ': magia inata/herança sobrenatural — magias ou efeitos pagando PM, atributo-chave conforme o livro da raça.';
    if (/Sensibilidade|Intolerância|Aversão|Tabu|Fraqueza|Dependência|Preço/.test(name)) return name + ': fraqueza racial — penalidade ou proibição que o mestre cobra em cena (detalhe no livro).';
    return name + ': habilidade racial de suplemento — efeito, ação e custo em PM conforme o livro da raça; anote os números na ficha ao escolher.';
  }
  races.forEach(function (r) {
    r.abilities = (r.abilities || []).map(function (a) {
      var nome = String(a).split(':')[0].trim();
      return ABIL[nome] || (String(a).indexOf(':') > 0 ? a : abilFallback(nome));
    });
    if (r.size === 'Pequeno') append(r, 'Tamanho Pequeno: +2 em Furtividade, −2 em manobras de combate.');
    if (r.size === 'Grande') append(r, 'Tamanho Grande: −2 em Furtividade, +2 em manobras de combate e alcance corpo a corpo maior.');
    if (r.source && r.source !== 'Livro Básico') {
      append(r, 'Raça de ' + r.source + ': atributos e nomes conferem com o catálogo; números finos de cada habilidade (custo em PM, CD, duração) devem ser confirmados no livro.');
    }
  });

  // ---- Origens: benefício = perícia treinada ou poder; itens são
  // extras (livro básico). Em Heróis de Arton o formato lista perícias
  // e itens como benefícios a escolher (2 no total).
  var ORIGIN_POWER = {
    'Medicina': 'Medicina: com maleta de medicamentos, ação padrão e 1 PM, cure um aliado adjacente (teste de Cura; valor conforme o livro), 1 vez por cena por alvo.',
    'Membro da Igreja': 'Membro da Igreja: hospedagem, comida e ajuda básica em templos da sua fé; fiéis tratam você como autoridade religiosa.',
    'Vontade de Ferro': 'Vontade de Ferro: +1 PM a cada 2 níveis e +2 em Vontade.',
    'Amigo Especial': 'Amigo Especial: um parceiro animal (cão, cavalo, pônei ou trobo) que age com você e evolui por patamares.',
    'Lembranças Graduais': 'Lembranças Graduais: o mestre escolhe 1 perícia treinada e 1 poder para você, revelados aos poucos conforme a memória volta.',
    'Comandar': 'Comandar: ação de movimento, 1 PM: aliados em alcance médio (30m) recebem +1 em testes de perícia até o fim da cena.',
    'Sangue Azul': 'Sangue Azul: reconhecimento nobre — acesso a cortes, crédito e +2 em Diplomacia/Intimidação com a nobreza e servos dela.',
    'Frutos do Trabalho': 'Frutos do Trabalho: você fabrica/mantém seu equipamento e vende seu ofício entre aventuras (renda e desconto em itens do seu ofício).',
    'Sortudo': 'Sortudo: 1 PM para rolar novamente um teste recém-feito e ficar com o melhor resultado (limite por cena conforme o livro).',
    'Atraente': 'Atraente: +2 em Diplomacia, Enganação e Intimidação contra quem possa se atrair por você.',
    'Dom Artístico': 'Dom Artístico: +2 em Atuação e pode se sustentar/apresentar em qualquer cidade.',
    'Torcida': 'Torcida: com plateia torcendo por você, +2 em testes de perícia e de ataque na cena da apresentação/luta.',
    'Esse Cheiro': 'Esse Cheiro: faro para substâncias — identifica venenos, poções e reagentes pelo cheiro (teste de Ofício/Percepção).',
    'Venefício': 'Venefício: proficiência com venenos: aplica sem risco de se envenenar e a CD dos seus venenos aumenta.',
    'À Prova de Tudo': 'À Prova de Tudo: resistência a dano de ambiente (frio, calor, queda) e +2 em Fortitude contra efeitos do clima/terreno.',
    'Estilo de Disparo': 'Estilo de Disparo: +2 nas rolagens de dano com armas de ataque à distância.',
    'Sentidos Aguçados': 'Sentidos Aguçados: +2 em Percepção e não fica desprevenido por camuflagem leve.',
    'Confissão': 'Confissão: pode usar Intimidação para obter informações sem pagar o custo normal da perícia (ameaça que dispensa suborno/tempo).',
    'Alpinista Social': 'Alpinista Social: mistura-se a qualquer círculo social; +2 em Diplomacia/Enganação para se passar por quem não é.',
    'Aparência Inofensiva': 'Aparência Inofensiva: inimigos tendem a ignorá-lo — Vontade CD 15 para um inimigo decidir atacá-lo primeiro (valor de ficha de exemplo).',
    'Acrobático': 'Acrobático: +2 em Acrobacia e reduz dano de queda.',
    'Truque de Mágica': 'Truque de Mágica: prestidigitação — pequenos efeitos de ilusão/manipulação pagando PM, sem ser conjurador.',
    'Punguista': 'Punguista: +2 em Ladinagem para furtar e esconder objetos pequenos.',
    'Médico de Campo': 'Médico de Campo: estabiliza e cura em combate melhor que o normal (bônus em Cura sob pressão).',
    'Busca Interior': 'Busca Interior: meditação recupera PM/foco em descanso curto conforme o livro.',
    'Lobo Solitário': 'Lobo Solitário: +1 em testes de perícia e na Defesa enquanto não houver aliado em alcance curto (9m).',
    'Desejo de Liberdade': 'Desejo de Liberdade: +2 para escapar de amarras, agarrões e prisão (Acrobacia/Atletismo/Ladinagem).',
    'Vitalidade': 'Vitalidade: +1 PV por nível.',
    'Palpite Fundamentado': 'Palpite Fundamentado: 1 PM para somar Inteligência a um teste de perícia de conhecimento/investigação conforme o livro.',
    'Água no Feijão': 'Água no Feijão: comida simples que restaura — refeição preparada por você ajuda o grupo a recuperar PV/PM no descanso.',
    'Ginete': 'Ginete (origem): +2 em Cavalgar e não cai da montaria ao sofrer dano com facilidade.',
    'Cultura Exótica': 'Cultura Exótica: 1 PM para fazer um teste de perícia só treinada mesmo sem ser treinado nela.',
    'Pão e Circo': 'Pão e Circo: multidões o adoram — +2 em Atuação/Diplomacia com plateia e acesso a arenas.',
    'Detetive': 'Detetive: +2 em Investigação para seguir pistas e reconstruir cenas.',
    'Investigador': 'Investigador: +2 em Investigação e Intuição para interrogar e notar mentiras.',
    'Herança': 'Herança: um bem de família valioso (arma, item ou propriedade) que é seu por direito — e pode atrair problema.',
    'Coração Heroico': 'Coração Heroico: PM extras e coragem — +2 contra medo e reserva para feitos heroicos.',
    'Surto Heroico': 'Surto Heroico: 5 PM para uma ação padrão ou de movimento extra, 1 vez por rodada.',
    'Passagem de Navio': 'Passagem de Navio: transporte marítimo/fluvial gratuito ou barato e contatos em portos.',
    'Vendedor de Carcaças': 'Vendedor de Carcaças: vende peles, presas e troféus por preço melhor e sabe o que vale numa criatura morta.',
    'Foco em Perícia': 'Foco em Perícia: +2 numa perícia escolhida.',
    'Rede de Contatos': 'Rede de Contatos: em cidades, encontra quem sabe/vende/ajuda com um teste social.',
    'Negociação': 'Negociação: compra mais barato e vende mais caro (desconto/acréscimo conforme o livro).',
    'Proficiência': 'Proficiência: escolha armas marciais, armas de fogo, armaduras pesadas ou escudos e torne-se proficiente.',
    'Escavador': 'Escavador: cava e minera rápido; +2 em Atletismo/Ofício para escavação e notar veios/túneis.',
    'Mochileiro': 'Mochileiro: carrega mais sem sobrecarga e viaja leve (capacidade de carga maior).',
    'Quebra-Galho': 'Quebra-Galho: improvisa ferramenta/conserto com o que tiver, sem penalidade por falta de equipamento.',
    'Estoico': 'Estoico: +2 em Fortitude/Vontade contra dor, fome, frio e efeitos de resistência prolongada.',
    'Antigo Mestre': 'Antigo Mestre: um mestre (vivo ou memória) que ensina, empresta item e cobra favores.',
    'Vida Rústica': 'Vida Rústica: sobrevive no mato sem suprimentos e +2 em Sobrevivência para achar comida/abrigo.',
    'Influência Militar': 'Influência Militar: patente/respeito entre soldados; acesso a quartéis, suprimentos e ordens menores.',
    'Gororoba': 'Gororoba: comida de taverna que restaura PV/PM no descanso e levanta o moral do grupo.',
    'Atlético': 'Atlético: +2 em Atletismo e deslocamento maior ao correr/escalar/nadar.',
    'Esforçado': 'Esforçado: quando falha por pouco num teste físico, pode gastar PM para tentar de novo conforme o livro.',
    'um poder de combate': 'Um poder de combate: escolha um poder geral de combate cujos pré-requisitos cumpra.',
    'um poder da Tormenta': 'Um poder da Tormenta: escolha um poder de tormenta (com o preço social/corrupção que ele cobra).'
  };
  origins.forEach(function (o) {
    var bens = o.benefits || [];
    var notas = bens.map(function (b) {
      var nome = String(b).replace(/^Poder:\s*/, '');
      return ORIGIN_POWER[nome] || null;
    }).filter(Boolean);
    if (o.name === 'Amnésico') {
      o.summary = 'Exceção à regra das origens: o mestre escolhe para você 1 perícia treinada e 1 poder (Lembranças Graduais), revelados aos poucos. Itens iniciais: até T$ 500 aprovados pelo mestre, mais uma pista do passado.';
    } else if (o.source === 'Heróis de Arton') {
      o.summary = 'Origem de Heróis de Arton (formato novo): escolha 2 benefícios entre as perícias listadas e os itens iniciais' +
        (bens.length ? ' — perícias: ' + bens.join(', ') : ' — as perícias desta origem não estão catalogadas aqui, confira no livro') +
        '. Itens: ' + (o.items || '—') + '.';
    } else {
      o.summary = 'Escolha 2 benefícios entre: ' + bens.join('; ') +
        '. Além disso, comece com os itens da origem (não contam como benefício): ' +
        (o.items || '—') + '.';
    }
    if (notas.length) o.benefitNotes = notas;
  });

  // ---- Poderes gerais: pré-requisito, ação, custo em PM e efeito.
  // catalog=true = definição do catálogo CODEX (não confirmado como
  // poder oficial com esse nome/número; vale como regra da casa).
  // [nome, pré-requisito, ação, PM, efeito, catalogo?]
  var POWERS_FIX = [
    ['Acuidade com Arma', 'Destreza 1+', 'passivo', 0, 'Com armas leves ou ágeis, use Destreza no lugar de Força nos testes de ataque e nas rolagens de dano corpo a corpo.'],
    ['Arquearia', '', 'passivo', 0, '+2 em testes de ataque com armas de ataque à distância.', 1],
    ['Ataque Poderoso', 'Força 1+', 'livre (ao atacar)', 0, 'Antes de um ataque corpo a corpo, declare: −2 no teste de ataque e +5 na rolagem de dano daquele golpe. Sem custo em PM.'],
    ['Combate Defensivo', '', 'livre (ao atacar)', 0, 'Ao atacar, aceite −2 em todos os seus testes de ataque para receber +5 na Defesa até o início do seu próximo turno.'],
    ['Combate com Duas Armas', 'Destreza 1+', 'livre', 1, 'Gaste 1 PM para fazer um ataque adicional com uma arma leve na mão inábil, na mesma ação padrão de ataque.', 1],
    ['Combate com Escudo', '', 'passivo', 0, 'Pode atacar com o escudo (dano 1d6 de impacto, crítico x2) sem perder o bônus de Defesa dele na rodada.', 1],
    ['Desarmar Aprimorado', '', 'passivo', 0, '+2 em testes de manobra para desarmar e a manobra não provoca ataque de oportunidade.', 1],
    ['Derrubar Aprimorado', '', 'passivo', 0, '+2 em testes de manobra para derrubar e a manobra não provoca ataque de oportunidade.', 1],
    ['Agarrar Aprimorado', '', 'passivo', 0, '+2 em testes de manobra para agarrar/manter agarrão e a manobra não provoca ataque de oportunidade.', 1],
    ['Foco em Arma', '', 'passivo', 0, '+2 em testes de ataque com um tipo de arma à escolha (ex.: espada longa). Pode ser escolhido várias vezes para armas diferentes.', 1],
    ['Especialização em Arma', 'Foco em Arma', 'passivo', 0, '+2 nas rolagens de dano com a arma do seu Foco em Arma.'],
    ['Crítico Aprimorado', '', 'passivo', 0, 'A margem de ameaça das suas armas aumenta em 1 (ex.: 19–20 vira 18–20).', 1],
    ['Tiro Preciso', '', 'passivo', 0, 'Ignora cobertura leve e camuflagem leve em ataques à distância e não sofre penalidade por atirar em alvo engajado em corpo a corpo.', 1],
    ['Tiro Longo', '', 'passivo', 0, 'Dobra o alcance das suas armas de distância e ignora a penalidade por distância longa.', 1],
    ['Saque Rápido', '', 'livre', 0, '+2 em Iniciativa e pode sacar ou guardar itens como ação livre.'],
    ['Iniciativa Aprimorada', '', 'passivo', 0, '+4 em Iniciativa.', 1],
    ['Reflexos em Combate', '', 'passivo', 0, '+2 na Defesa contra ataques de oportunidade e pode fazer 1 reação extra por rodada só para ataques de oportunidade.', 1],
    ['Ataque Furtivo Aprimorado', 'ataque furtivo', 'passivo', 0, 'Seu dano de ataque furtivo aumenta em +1d6.', 1],
    ['Arma Improvisada', '', 'passivo', 0, 'Não sofre penalidade por usar armas improvisadas e o dano delas sobe um passo (ex.: 1d6 vira 1d8).', 1],
    ['Quebrar Aprimorado', '', 'passivo', 0, '+2 em testes de manobra para quebrar armas/escudos e a manobra não provoca ataque de oportunidade.', 1],
    ['Montaria de Combate', 'Cavalgar treinada', 'passivo', 0, 'Sua montaria recebe +2 na Defesa e você não cai dela ao sofrer dano (sem teste).', 1],
    ['Investida Poderosa', '', 'livre (na investida)', 1, 'Gaste 1 PM numa investida: +2d6 de dano no ataque da investida, mas −2 na Defesa até o próximo turno.', 1],
    ['Defesa Aprimorada', '', 'passivo', 0, '+1 na Defesa.', 1],
    ['Esquiva', 'Destreza 1+', 'passivo', 0, '+2 na Defesa e em testes de Reflexos.'],
    ['Bloqueio com Escudo', 'proficiência com escudos', 'reação', 1, 'Gaste 1 PM como reação a um ataque contra você: +4 na Defesa contra esse ataque (precisa estar empunhando escudo).', 1],
    ['Riposte', '', 'reação', 1, 'Quando um inimigo adjacente erra um ataque corpo a corpo contra você, gaste 1 PM para atacá-lo de volta como reação.', 1],
    ['Golpe Atordoante', '', 'livre (ao acertar)', 2, 'Ao acertar um ataque corpo a corpo, gaste 2 PM: o alvo testa Fortitude (CD = 10 + metade do nível + Força) ou fica atordoado por 1 rodada.', 1],
    ['Finta Aprimorada', 'Enganação treinada', 'movimento', 0, '+2 em Enganação para fintar e pode fintar como ação de movimento (alvo fintado fica desprevenido contra seu próximo ataque).'],
    ['Sortudo', '', 'reação', 1, 'Gaste 1 PM para rolar novamente um teste recém-feito e ficar com o melhor resultado (limite por cena conforme o livro).'],
    ['Heroísmo', '', 'livre', 0, '1 vez por dia, receba PM temporários iguais ao seu nível até o fim da cena.', 1],
    ['Torcida', '', 'passivo', 0, 'Com plateia torcendo por você, +2 em testes de perícia e de ataque durante a apresentação/luta.', 1],
    ['Liderança', 'Carisma 1+', 'passivo', 0, 'Aliados em alcance curto (9m) que possam ouvi-lo recebem +1 em testes de resistência e contra medo.', 1],
    ['Parceiro', '', 'passivo', 0, 'Um parceiro (animal, montaria, ajudante ou autômato) que age com você, tem ficha simplificada e evolui por patamares de nível.'],
    ['Riqueza', '', 'passivo', 0, 'Patrimônio e renda entre aventuras: crédito, propriedades e dinheiro para gastos sociais conforme o mestre.', 1],
    ['Contatos', '', 'passivo', 0, 'Em cidades e portos, encontra quem sabe, vende ou ajuda com um teste social; 1 favor relevante por aventura.', 1],
    ['Fama', '', 'passivo', 0, '+2 em Diplomacia e Intimidação onde sua fama chegou — e você é reconhecido, para o bem e para o mal.', 1],
    ['Sorte dos Hynnes', 'hynne ou equivalente', 'reação', 1, 'Gaste 1 PM para rolar novamente um teste de resistência recém-falho e ficar com o melhor resultado.', 1],
    ['Destino Manifesto', '', 'reação', 2, 'Gaste 2 PM para rolar novamente qualquer teste e ficar com o melhor resultado; 1 vez por aventura, pode evitar cair a 0 PV ficando com 1 PV.', 1],
    ['Presença Aterradora', 'Carisma 1+', 'movimento', 1, 'Ação de movimento, 1 PM: criaturas em alcance curto (9m) testam Vontade (CD = 10 + metade do nível + CAR) ou ficam abaladas até o fim da cena.', 1],
    ['Comandar', '', 'movimento', 1, 'Ação de movimento, 1 PM: aliados em alcance médio (30m) recebem +1 em testes de perícia até o fim da cena.'],
    ['Magia Acelerada', 'conjurar magias', 'livre', 4, 'Ao conjurar, gaste +4 PM para mudar a execução da magia para ação livre. O total (base + aprimoramentos + aceleração) continua limitado pelo seu nível na classe conjuradora.'],
    ['Elevar Magia', 'conjurar magias', 'livre', 1, 'Ao conjurar, gaste +1 PM por +1 na CD para resistir à magia (respeitando o limite de PM por magia).', 1],
    ['Foco em Magia', 'conjurar magias', 'passivo', 0, 'Escolha uma magia que você conhece: ela custa 1 PM a menos (mínimo 1 PM).', 1],
    ['Magia Ampliada', 'conjurar magias', 'livre', 2, 'Ao conjurar, gaste +2 PM para dobrar o alcance ou aumentar a área em 50%.', 1],
    ['Magia Potencializada', 'conjurar magias', 'livre', 2, 'Ao conjurar, gaste +2 PM para rolar novamente os dados de dano/cura que resultarem 1 ou 2 (uma vez por dado).', 1],
    ['Magia Silenciosa', 'conjurar magias', 'livre', 1, 'Ao conjurar, gaste +1 PM para lançar a magia sem precisar falar.', 1],
    ['Magia Sem Gestos', 'conjurar magias', 'livre', 1, 'Ao conjurar, gaste +1 PM para lançar a magia sem gestos (mãos ocupadas/amarradas não impedem).', 1],
    ['Conjurar em Combate', 'conjurar magias', 'passivo', 0, '+2 em Misticismo para conjurar sob ameaça e suas magias não provocam ataque de oportunidade por conjuração.', 1],
    ['Contra-Magia', 'Misticismo treinada', 'reação', 1, 'Reação, 1 PM: teste de Misticismo oposto ao do conjurador em alcance curto (9m) para dissipar a magia que ele está lançando.', 1],
    ['Foco em Escola', 'conjurar magias', 'passivo', 0, '+1 na CD para resistir às suas magias de uma escola escolhida.', 1],
    ['Reserva de Mana', '', 'passivo', 0, '+3 PM no total, e +1 PM adicional a cada 5 níveis.', 1],
    ['Recuperar Mana', '', 'passivo', 0, '1 vez por dia, num descanso curto (1 hora), recupere PM iguais ao seu nível.', 1],
    ['Magia Inata', '', 'padrão', 1, 'Aprenda 1 magia de 1º círculo (arcana ou divina) e lance-a pagando o PM normal, atributo-chave Carisma, mesmo sem ser conjurador.', 1],
    ['Toque Mágico', 'conjurar magias', 'livre', 1, 'Ao conjurar magia de toque, gaste +1 PM para lançá-la em alcance curto (9m) em vez de tocar o alvo.', 1],
    ['Foco em Perícia', '', 'passivo', 0, '+2 numa perícia escolhida. Pode ser escolhido várias vezes para perícias diferentes.'],
    ['Treinamento em Perícia', '', 'passivo', 0, 'Torne-se treinado em 2 perícias quaisquer.'],
    ['Fortitude Maior', '', 'passivo', 0, '+2 em Fortitude e pode rolar novamente 1 teste contra veneno/doença por cena.', 1],
    ['Vontade de Ferro', '', 'passivo', 0, '+1 PM a cada 2 níveis e +2 em Vontade.'],
    ['Reflexos Rápidos', '', 'passivo', 0, '+2 em Reflexos e +2 em Iniciativa.', 1],
    ['Sentidos Aguçados', '', 'passivo', 0, '+2 em Percepção e não fica desprevenido por camuflagem leve.'],
    ['Resistência a Energia', '', 'passivo', 0, 'Resistência 5 a um tipo de energia escolhido (fogo, frio, eletricidade, ácido ou trevas); sobe por patamar de nível.', 1],
    ['Vitalidade', '', 'passivo', 0, '+1 PV por nível.'],
    ['Atlético', '', 'passivo', 0, '+2 em Atletismo e seu deslocamento ao correr, escalar ou nadar aumenta em 3m.', 1],
    ['Acrobático', '', 'passivo', 0, '+2 em Acrobacia e reduz o dano de quedas à metade (com teste bem-sucedido).', 1],
    ['Furtivo', '', 'passivo', 0, '+2 em Furtividade e pode se esconder se movendo sem a penalidade normal.', 1],
    ['Persuasivo', '', 'passivo', 0, '+2 em Diplomacia e Enganação.', 1],
    ['Intimidador', '', 'passivo', 0, '+2 em Intimidação; quem você abala com Intimidação continua abalado até o fim da cena.', 1],
    ['Investigador', '', 'passivo', 0, '+2 em Investigação e Intuição.', 1],
    ['Sobrevivente', '', 'passivo', 0, '+2 em Sobrevivência e em Fortitude contra ambiente (frio, calor, fome); descanso em condições ruins não reduz sua recuperação.', 1],
    ['Medicina de Campo', 'Cura treinada', 'padrão', 1, 'Ação padrão, 1 PM, com maleta de medicamentos: cure um aliado adjacente em 1d8 + Sabedoria PV, 1 vez por cena por alvo.', 1],
    ['Veneno', '', 'passivo', 0, 'Proficiência com venenos: aplica sem risco de se envenenar e a CD dos seus venenos aumenta em +2.', 1],
    ['Armadilhas', '', 'passivo', 0, 'Monta armadilhas de caça/combate com Ofício ou Sobrevivência (CD conforme o efeito: dano, imobilização ou alarme).', 1],
    ['Línguas', '', 'passivo', 0, 'Aprenda 3 línguas adicionais, mais 1 por ponto de Inteligência.', 1],
    ['Artífice', 'Ofício treinada', 'passivo', 0, '+2 em Ofício e fabrica itens superiores em metade do tempo/custo normal.', 1],
    ['Montaria', '', 'passivo', 0, '+2 em Cavalgar, sua montaria se desloca +3m e você ataca montado sem penalidade.', 1],
    ['Natação / Escalada', '', 'passivo', 0, 'Deslocamento de natação e de escalada igual à metade do deslocamento terrestre e +2 em Atletismo para nadar/escalar.', 1],
    ['Visão no Escuro', '', 'passivo', 0, 'Enxerga no escuro até 18m (em preto e branco), sem camuflagem por escuridão nesse alcance.', 1],
    ['Armadura Natural', '', 'passivo', 0, '+2 na Defesa por couraça/pele grossa (não acumula com outra armadura natural).', 1],
    ['Ataque Natural', '', 'passivo', 0, 'Garra ou mordida: arma natural corpo a corpo, dano 1d6 + Força, crítico x2, ágil.', 1],
    ['Carapaça', 'lefou ou exposição à Tormenta', 'passivo', 0, 'Placas quitinosas: +2 na Defesa.', 1],
    ['Garras da Tormenta', 'lefou ou exposição à Tormenta', 'passivo', 0, 'Garras deformadas: arma natural corpo a corpo, dano 1d6 + Força de corte, crítico x2, ágil.', 1],
    ['Olhos da Tormenta', 'lefou ou exposição à Tormenta', 'passivo', 0, 'Visão no escuro e +2 em Percepção; seus olhos denunciam a corrupção.', 1],
    ['Mente Alienígena', 'lefou ou exposição à Tormenta', 'passivo', 0, '+2 em Vontade contra efeitos mentais e resistência a dano psíquico 5.', 1],
    ['Sangue Ácido', 'lefou ou exposição à Tormenta', 'passivo', 0, 'Quem fere você em corpo a corpo sofre 1d4 de dano de ácido pelo sangue que espirra.', 1],
    ['Tentáculo', 'lefou ou exposição à Tormenta', 'livre', 1, 'Gaste 1 PM: um tentáculo brota por 1 cena — alcance corpo a corpo +1,5m e +2 em manobras de agarrar.', 1],
    ['Asas Membranosas', 'lefou ou exposição à Tormenta', 'movimento', 1, 'Ação de movimento, 1 PM: asas membranosas por 1 cena, voo com deslocamento 9m.', 1],
    ['Fome da Tormenta', 'lefou ou exposição à Tormenta', 'livre', 1, 'Ao reduzir uma criatura a 0 PV, gaste 1 PM para recuperar 1d6 PV devorando a essência dela.', 1],
    ['Voz do Vazio', 'lefou ou exposição à Tormenta', 'padrão', 1, 'Ação padrão, 1 PM: criaturas em alcance curto (9m) testam Vontade (CD = 10 + metade do nível + CAR) ou ficam abaladas até o fim da cena.', 1],
    ['Forma Aberrante', 'vários poderes de tormenta', 'movimento', 2, 'Ação de movimento, 2 PM, cena: forma monstruosa com +2 em Força e Destreza, +2 na Defesa e redução de dano 5.', 1],
    ['Resistência à Tormenta', '', 'passivo', 0, '+5 em testes de resistência contra efeitos de lefeu e da Tormenta (como o lefou).', 1],
    ['Sentir a Tormenta', '', 'passivo', 0, 'Sente áreas e criaturas da Tormenta em alcance médio (30m) como um arrepio na nuca.', 1]
  ];
  POWERS_FIX.forEach(function (row) {
    set(PC, row[0], { prereq: row[1], action: row[2], pm: row[3],
      summary: row[4], catalog: !!row[5] });
  });

  // ---- Magias: círculo/custo conferidos onde há fonte; alvo e
  // resistência preenchidos; aprimoramentos reais nas confirmadas e
  // nota honesta nas demais. Alcances: curto 9m, médio 30m, longo 90m.
  // CD para resistir: 10 + metade do nível + atributo-chave.
  var CIRCLE_PM = { 1: 1, 2: 3, 3: 6, 4: 10, 5: 15 };
  function spellFix(name, fields) {
    var s = SC[name];
    if (!s) return;
    if (fields.name && fields.name !== name) s.alias = name;
    Object.keys(fields).forEach(function (k) { s[k] = fields[k]; });
    if (s.circle && CIRCLE_PM[s.circle]) s.pm = CIRCLE_PM[s.circle];
    s.confirmed = true;
  }
  spellFix('Mísseis Mágicos', { name: 'Seta Infalível de Talude', circle: 1,
    type: 'arcana', school: 'evocação', action: 'padrão',
    range: 'médio (30m)', target: '2 setas em criaturas à escolha',
    duration: 'instantânea', resistance: 'nenhuma (acerto automático)',
    summary: 'Duas setas de energia que acertam automaticamente: cada uma causa 1d4+1 de dano de essência, no mesmo alvo ou em alvos diferentes.',
    enhancements: ['+2 PM: uma seta adicional (pode repetir para mais setas, respeitando o limite de PM por magia).'] });
  spellFix('Armadura Arcana', { circle: 1, action: 'padrão',
    range: 'pessoal', target: 'você', duration: 'cena',
    resistance: 'nenhuma',
    summary: 'Película de força invisível sobre o corpo: +5 na Defesa até o fim da cena, sem peso nem penalidade de armadura. Não acumula com bônus de armadura vestida.',
    enhancements: ['+2 PM: +1 adicional na Defesa (cumulativo).'] });
  spellFix('Toque Chocante', { circle: 1, action: 'padrão', range: 'toque',
    target: '1 criatura', duration: 'instantânea',
    resistance: 'nenhuma (teste de ataque corpo a corpo)',
    summary: 'Descarga elétrica na mão: ataque corpo a corpo que causa 2d8+2 de dano de eletricidade. Alvo de armadura de metal é mais fácil de acertar com esta magia.',
    enhancements: ['+1 PM: +1d8+1 de dano de eletricidade (cumulativo).'] });
  spellFix('Arma Mágica', { circle: 1, action: 'padrão', range: 'toque',
    target: '1 arma', duration: 'cena', resistance: 'nenhuma',
    summary: 'A arma tocada recebe +1 em testes de ataque e rolagens de dano até o fim da cena.',
    enhancements: ['+2 PM: +1 adicional de bônus (máximo igual ao seu círculo máximo).',
      '+2 PM: a arma causa +1d6 de dano de um elemento à escolha (ácido, eletricidade, fogo ou frio).',
      '+3 PM: o dano elemental sobe para +2d6 (requer o aprimoramento anterior).'] });
  spellFix('Curar Ferimentos', { circle: 1, type: 'divina',
    action: 'padrão', range: 'toque', target: '1 criatura',
    duration: 'instantânea', resistance: 'nenhuma (Vontade metade contra morto-vivo)',
    summary: 'Toque que fecha feridas: cure 2d8+2 PV de uma criatura. Truque: sem gastar PM, contra morto-vivo causa 1d8 de dano de luz (Vontade metade). Em Tormenta 20 não há "curar moderado/maior/em massa" como magias separadas: são aprimoramentos desta.',
    enhancements: ['+1 PM: cure +1d8+1 PV adicionais (cumulativo).',
      '+2 PM: também remove a condição fatigado.',
      '+2 PM: alcance curto (9m) em vez de toque.',
      '+5 PM: alcance curto e afeta criaturas à escolha na área.'] });
  ['Curar Ferimentos Moderado', 'Curar Ferimentos Maior',
   'Curar Ferimentos em Massa'].forEach(function (n, i) {
    spellFix(n, { name: 'Curar Ferimentos (uso aprimorado ' +
      ['+dados de cura', 'alcance curto', 'vários alvos'][i] +
      ' — não é magia separada)', circle: 1, type: 'divina',
      action: 'padrão', range: i === 0 ? 'toque' : 'curto (9m)',
      target: i === 2 ? 'criaturas à escolha' : '1 criatura',
      duration: 'instantânea', resistance: 'nenhuma',
      summary: 'Não é uma magia separada em Tormenta 20: é Curar Ferimentos (1º círculo, 1 PM, cura 2d8+2 PV) com aprimoramentos — +1 PM por +1d8+1 de cura (cumulativo), +2 PM para alcance curto, +5 PM para curto afetando criaturas à escolha. O total gasto não passa seu nível na classe.',
      enhancements: ['Veja os aprimoramentos de Curar Ferimentos.'] });
  });
  spellFix('Bola de Fogo', { circle: 2, type: 'arcana', school: 'evocação',
    action: 'padrão', range: 'médio (30m)', target: 'esfera de 6m de raio',
    duration: 'instantânea', resistance: 'Reflexos metade',
    summary: 'Explosão de chamas numa esfera de 6m de raio: 6d6 de dano de fogo em todas as criaturas na área (Reflexos metade). É magia de 2º círculo (3 PM), não de 3º.',
    enhancements: ['+2 PM: +2d6 de dano de fogo (cumulativo).',
      '+2 PM: em vez de explodir, cria uma esfera flamejante Média por 1 cena: criatura que começar o turno adjacente ou entrar nela sofre 3d6 de fogo (1 vez por rodada); você move a esfera 9m com ação de movimento.',
      '+3 PM: a bola dura 1 dia como uma pedra detonável: pode ser arremessada em alcance curto ou detonada como reação.'] });
  spellFix('Relâmpago', { circle: 2, type: 'arcana', school: 'evocação',
    action: 'padrão', range: 'médio (30m)', target: 'linha de 30m',
    duration: 'instantânea', resistance: 'Reflexos metade',
    summary: 'Rajada elétrica em linha: 6d6 de dano de eletricidade em todas as criaturas na linha (Reflexos metade). Magia de 2º círculo (3 PM).',
    enhancements: ['+2 PM: +2d6 de dano de eletricidade (cumulativo).',
      '+3 PM: em vez de linha, atinge criaturas à escolha no alcance (requer acesso ao 3º círculo).'] });
  spellFix('Velocidade', { circle: 2, type: 'arcana', action: 'padrão',
    range: 'curto (9m)', target: '1 criatura', duration: 'sustentada (1 PM/rodada)',
    resistance: 'nenhuma',
    summary: 'O alvo ganha uma ação padrão extra por turno enquanto você sustentar a magia (1 PM por rodada). A ação extra não pode ser usada para conjurar magias nem ativar engenhocas.',
    enhancements: ['+7 PM: alcance pessoal e a ação extra pode ser usada para conjurar (requer acesso ao 4º círculo).'] });
  spellFix('Dissipar Magia', { circle: 2, action: 'padrão',
    range: 'médio (30m)', target: '1 criatura, objeto ou efeito mágico',
    duration: 'instantânea', resistance: 'nenhuma (teste de Misticismo oposto)',
    summary: 'Encerra efeitos mágicos no alvo: teste de Misticismo contra a CD do efeito/conjurador. Magia de 2º círculo (3 PM).',
    enhancements: ['+2 PM: afeta todos os efeitos mágicos no alvo de uma vez (catálogo).'] });
  spellFix('Invisibilidade', { circle: 2, type: 'arcana', school: 'ilusão',
    action: 'livre', range: 'pessoal', target: 'você', duration: '1 rodada',
    resistance: 'nenhuma',
    summary: 'Execução livre: você fica invisível por 1 rodada — camuflagem total, +10 em Furtividade para não ser ouvido e inimigos desprevenidos contra seus ataques. Termina se você fizer ação hostil.',
    enhancements: ['+1 PM: execução padrão, alcance toque, afeta 1 criatura ou objeto até tamanho Grande.',
      '+3 PM: duração cena (requer acesso ao 3º círculo).',
      '+3 PM: duração sustentada (1 PM/rodada).'] });
  spellFix('Imagem Espelhada', { circle: 1, type: 'arcana', school: 'ilusão',
    action: 'padrão', range: 'pessoal', target: 'você', duration: 'cena',
    resistance: 'nenhuma',
    summary: 'Três cópias ilusórias suas se movem com você: +6 na Defesa até o fim da cena. Magia de 1º círculo (1 PM).',
    enhancements: ['+2 PM: uma cópia adicional (e bônus de Defesa maior, conforme o livro).'] });
  spellFix('Imobilizar Pessoa', { name: 'Imobilizar', circle: 3,
    type: 'universal', action: 'padrão', range: 'curto (9m)',
    target: '1 humanoide ou animal', duration: 'cena',
    resistance: 'Vontade parcial',
    summary: 'O alvo fica paralisado até o fim da cena. Se passar na Vontade, fica apenas lento. A cada rodada, pode gastar ação completa para testar Vontade de novo e se livrar. Magia universal de 3º círculo (6 PM).',
    enhancements: ['+2 PM: um alvo adicional.',
      '+3 PM: afeta qualquer criatura, não só humanoide/animal (requer acesso ao 4º círculo).'] });
  spellFix('Voo', { circle: 3, action: 'padrão', range: 'toque',
    target: '1 criatura', duration: 'cena', resistance: 'nenhuma',
    summary: 'O alvo voa com deslocamento igual ao terrestre (ou maior, conforme o livro) até o fim da cena.',
    enhancements: ['+2 PM: deslocamento de voo maior ou um alvo adicional (catálogo).'] });
  spellFix('Banimento', { circle: 3, type: 'divina', action: 'padrão',
    range: 'médio (30m)', target: '1 criatura extraplanar',
    duration: 'instantânea', resistance: 'Vontade nega',
    summary: 'Expulsa uma criatura extraplanar de volta ao plano de origem. Magia divina de 3º círculo (6 PM).',
    enhancements: ['+2 PM: um alvo extraplanar adicional (catálogo).'] });
  spellFix('Pele de Pedra (menor) / Pele de Árvore', { name: 'Pele de Pedra',
    circle: 3, type: 'universal', action: 'padrão', range: 'toque',
    target: '1 criatura', duration: 'cena', resistance: 'nenhuma',
    summary: 'A pele do alvo endurece como pedra: redução de dano físico até o fim da cena (valor conforme o livro). Magia universal de 3º círculo (6 PM).',
    enhancements: ['+2 PM: redução de dano maior (catálogo).'] });
  spellFix('Milagre', { name: 'Intervenção Divina', circle: 5,
    type: 'divina', school: 'universal', action: 'completa',
    range: 'longo (90m)', target: 'variável', duration: 'instantânea',
    resistance: 'variável',
    summary: 'A divindade intervém diretamente. Escolha um efeito: curar todos os PV e condições de até 10 criaturas em alcance longo; dissipar magias de até 4º círculo; ou sacrificar 2 PM adicionais por um efeito maior (ex.: criar item de até T$ 30.000, duplicar uma magia de até 4º círculo). Não se chama "Milagre" em Tormenta 20.',
    enhancements: ['+2 PM (sacrifício): efeito maior, a critério do mestre/divindade.'] });
  spellFix('Desejo', { circle: 5, type: 'arcana', school: 'transmutação',
    action: 'padrão', range: 'variável', target: 'variável',
    duration: 'variável', resistance: 'variável',
    summary: 'O ápice arcano: duplica magias menores, cria itens, desfaz desastres ou altera a realidade — sempre com preço e interpretação do mestre. Magia arcana de transmutação de 5º círculo (15 PM).',
    enhancements: ['Efeitos além do básico custam PM/condições extras a critério do mestre.'] });
  spellFix('Tentáculos Negros', { name: 'Tentáculos de Trevas', circle: 3,
    type: 'arcana', school: 'necromancia', action: 'padrão',
    range: 'médio (30m)', target: 'esfera de 6m de raio', duration: 'cena',
    resistance: 'Reflexos/Fortitude (agarrar)',
    summary: 'Tentáculos de trevas brotam do chão numa esfera de 6m de raio e agarram/esmagam quem estiver na área até o fim da cena. Magia de necromancia de 3º círculo (6 PM).',
    enhancements: ['+2 PM: dano dos tentáculos maior (catálogo).'] });
  spellFix('Convocar Monstro I–II', { name: 'Conjurar Monstro', circle: 1,
    action: 'padrão', range: 'curto (9m)', target: 'criatura conjurada',
    duration: 'cena', resistance: 'nenhuma',
    summary: 'Conjura um monstro aliado que luta por você até o fim da cena; aprimoramentos conjuram criaturas mais fortes. Começa no 1º círculo (1 PM) — não é uma magia por "nível de convocação" como em outros sistemas.',
    enhancements: ['+2 PM: criatura conjurada mais forte (catálogo — tabela no livro).'] });
  spellFix('Ilusão Menor', { name: 'Criar Ilusão', circle: 1,
    action: 'padrão', range: 'curto (9m)', target: 'área/objeto ilusório',
    duration: 'cena', resistance: 'Vontade desacredita',
    summary: 'Cria uma ilusão visual ou sonora simples (objeto, som, figura parada). Quem interage testa Vontade para perceber que é falso.',
    enhancements: ['+1 PM: ilusão maior ou com som e imagem juntos (catálogo).'] });
  spellFix('Enfeitiçar Pessoa', { name: 'Enfeitiçar', circle: 1,
    action: 'padrão', range: 'curto (9m)', target: '1 criatura',
    duration: 'cena', resistance: 'Vontade nega',
    summary: 'O alvo fica enfeitiçado: trata você como amigo e não o ataca de bom grado. Alvo hostil ou em combate recebe +5 no teste de resistência.',
    enhancements: ['+2 PM: duração maior ou um alvo adicional (catálogo).'] });
  spellFix('Proteção contra o Mal', { name: 'Proteção Divina', circle: 1,
    type: 'divina', action: 'padrão', range: 'toque', target: '1 criatura',
    duration: 'cena', resistance: 'nenhuma',
    summary: 'Proteção sagrada contra o mal: bônus de Defesa e de resistência contra criaturas e efeitos malignos até o fim da cena (valores no livro). Nome no catálogo ajustado para o padrão de Tormenta 20.',
    enhancements: ['+2 PM: bônus maiores ou área ao redor do alvo (catálogo).'] });
  spellFix('Escudo Arcano', { circle: 1, action: 'reação', range: 'pessoal',
    target: 'você', duration: '1 rodada', resistance: 'nenhuma',
    summary: 'Entrada do catálogo CODEX: reação que ergue uma barreira mágica e soma bônus na Defesa por 1 rodada. Em Tormenta 20, as proteções clássicas são Armadura Arcana (arcana) e Escudo da Fé (divina, reação, +2 na Defesa) — confira qual existe na sua mesa.',
    enhancements: ['+1 PM: duração cena em vez de 1 rodada (catálogo).'] });
  spellFix('Chuva de Meteoros', { circle: 5, type: 'arcana',
    action: 'padrão', range: 'longo (90m)', target: 'área do impacto',
    duration: 'instantânea', resistance: 'Reflexos metade',
    summary: 'Um meteorito enorme cai do céu sobre a área: dano massivo de impacto e fogo em tudo que estiver embaixo (dados no livro). Não é uma chuva de vários meteoros miráveis.',
    enhancements: ['+2 PM: área/dano maiores (catálogo).'] });
  ['Força do Touro', 'Agilidade do Gato', 'Vigor do Urso'].forEach(function (n) {
    spellFix(n, { name: 'Físico Aprimorado (' + n + ')', circle: 2,
      action: 'padrão', range: 'toque', target: '1 criatura',
      duration: 'cena', resistance: 'nenhuma',
      summary: 'Em Tormenta 20 os bônus de atributo vêm de Físico Aprimorado (atributos físicos) e Mente Aprimorada (mentais), não de uma magia por animal: o alvo recebe bônus num atributo físico até o fim da cena (valor no livro).',
      enhancements: ['+2 PM: bônus maior ou outro atributo (catálogo).'] });
  });
  ['Sabedoria da Coruja / Astúcia da Raposa', 'Esplendor da Águia'].forEach(function (n) {
    spellFix(n, { name: 'Mente Aprimorada (' + n + ')', circle: 2,
      action: 'padrão', range: 'toque', target: '1 criatura',
      duration: 'cena', resistance: 'nenhuma',
      summary: 'Em Tormenta 20 os bônus de atributo vêm de Mente Aprimorada (atributos mentais) e Físico Aprimorado (físicos): o alvo recebe bônus num atributo mental até o fim da cena (valor no livro).',
      enhancements: ['+2 PM: bônus maior ou outro atributo (catálogo).'] });
  });
  spells.forEach(function (s) {
    if (s.circle && CIRCLE_PM[s.circle]) s.pm = CIRCLE_PM[s.circle];
    if (!s.target) {
      s.target = /pessoal/.test(s.range || '') ? 'você' :
        /toque/.test(s.range || '') ? '1 criatura/objeto tocado' :
        /área|cone|linha/.test(s.range || '') ? 'criaturas na área' :
        '1 criatura';
    }
    if (!s.resistance) {
      s.resistance = /encantamento/.test(s.school || '')
        ? 'Vontade nega (CD = 10 + metade do nível + atributo-chave)'
        : 'conforme a magia (CD = 10 + metade do nível + atributo-chave, quando houver teste)';
    }
    s.range = String(s.range || '')
      .replace(/\bcurto\b(?!\s*\()/, 'curto (9m)')
      .replace(/\bmédio\b(?!\s*\()/, 'médio (30m)')
      .replace(/\blongo\b(?!\s*\()/, 'longo (90m)');
    if (!s.confirmed) {
      append(s, 'Custo base ' + s.pm + ' PM (' + s.circle + 'º círculo); ' +
        'o total com aprimoramentos não passa seu nível na classe ' +
        'conjuradora. Aprimoramentos abaixo são sugestão do catálogo ' +
        'CODEX — confira custo e efeito exatos no livro antes de usar ' +
        'em mesa oficial.');
    }
  });

  // ---- Itens: em Tormenta 20 armadura é leve ou pesada (não há
  // "média"). Pesada: não soma Destreza na Defesa, deslocamento −3m,
  // vestir leva 5 minutos e dormir com ela deixa fatigado. Penalidade
  // de armadura vale em Acrobacia, Furtividade, Ladinagem e Atletismo
  // para nadar; sem proficiência, vale em todas as perícias de For/Des.
  function itemFix(name, fields) {
    var i = IC[name];
    if (!i) return;
    if (fields.name && fields.name !== name) i.alias = name;
    Object.keys(fields).forEach(function (k) { i[k] = fields[k]; });
  }
  itemFix('Armadura acolchoada', { kind: 'armadura leve', price: 'T$ 5', defense: 1, penalty: 0 });
  itemFix('Armadura de couro', { kind: 'armadura leve', price: 'T$ 20', defense: 2, penalty: 0 });
  itemFix('Couro batido', { kind: 'armadura leve', price: 'T$ 35', defense: 3, penalty: -1 });
  itemFix('Gibão de peles', { kind: 'armadura leve', price: 'T$ 25', defense: 4, penalty: -3,
    summary: 'Peles grossas costuradas: a melhor Defesa entre as leves comuns, com penalidade pesada em perícias. É armadura leve (soma Destreza na Defesa).' });
  itemFix('Peitoral de aço', { name: 'Couraça', kind: 'armadura leve',
    price: 'T$ 500', defense: 5, penalty: -4,
    summary: 'Placa de metal moldada no tronco: Defesa de armadura pesada mantendo a Destreza, pelo preço de uma joia. É a armadura leve de elite.' });
  itemFix('Cota de malha', { kind: 'armadura pesada', price: 'T$ 150', defense: 6, penalty: -2,
    summary: 'Anéis de metal entrelaçados: armadura pesada clássica. Não soma Destreza na Defesa e reduz o deslocamento em 3m.' });
  itemFix('Armadura de placas (meia)', { name: 'Meia armadura',
    kind: 'armadura pesada', price: 'T$ 600', defense: 8, penalty: -4,
    summary: 'Placas parciais sobre cota de malha: tanque com alguma mobilidade. Não soma Destreza na Defesa; deslocamento −3m.' });
  itemFix('Armadura completa', { kind: 'armadura pesada', price: 'T$ 3.000',
    defense: 10, penalty: -5,
    summary: 'O tanque de guerra medieval: Defesa máxima, furtividade zero. Não soma Destreza na Defesa; deslocamento −3m; vestir leva 5 minutos (com ajuda) e dormir com ela deixa fatigado.' });
  itemFix('Escudo leve', { kind: 'escudo', price: 'T$ 5', defense: 1, penalty: -1,
    summary: 'Escudo pequeno preso ao antebraço: +1 na Defesa ocupando a mão do escudo.' });
  itemFix('Escudo pesado', { kind: 'escudo', price: 'T$ 15', defense: 2, penalty: -2,
    summary: 'Parede portátil: +2 na Defesa, ocupa a mão. Penalidade conferida pelo padrão do catálogo — confirme no livro.' });
  itemFix('Escudo de corpo (pavês)', { kind: 'escudo', defense: 4, penalty: -10,
    catalog: true,
    summary: 'Item do catálogo CODEX (escudo enorme de cerco, +4 na Defesa): não confirmado como item padrão de Tormenta 20 — use só se a mesa aprovar.' });
  items.push(
    { name: 'Brunea', kind: 'armadura pesada', price: 'T$ 50', defense: 5,
      penalty: -2, damage: '', crit: '',
      summary: 'Placas de metal costuradas em couro grosso: a armadura pesada mais barata. Não soma Destreza na Defesa; deslocamento −3m.' },
    { name: 'Loriga segmentada', kind: 'armadura pesada', price: 'T$ 250',
      defense: 7, penalty: -3, damage: '', crit: '',
      summary: 'Faixas de metal sobrepostas, estilo legionário: pesada intermediária. Não soma Destreza na Defesa; deslocamento −3m.' },
    { name: 'Bálsamo restaurador', kind: 'item alquímico', price: 'T$ 10',
      damage: 'cura 1d8+1', crit: '', defense: '', penalty: '',
      summary: 'Unguento de ervas: ação padrão para aplicar/beber e curar 1d8+1 PV. O curativo barato de toda mochila (preço do catálogo — confira no livro).' },
    { name: 'Essência de mana', kind: 'item alquímico', price: 'T$ 50',
      damage: 'recupera PM', crit: '', defense: '', penalty: '',
      summary: 'Frasco de energia condensada: ação padrão para beber e recuperar PM (quantidade conforme o livro).' },
    { name: 'Flechas (20)', kind: 'munição', price: 'T$ 1', damage: '',
      crit: '', defense: '', penalty: '',
      summary: 'Munição de arco: 20 flechas por T$ 1. Sem flecha, arco é só um pedaço de madeira.' },
    { name: 'Virotes (20)', kind: 'munição', price: 'T$ 2', damage: '',
      crit: '', defense: '', penalty: '',
      summary: 'Munição de besta: 20 virotes por T$ 2.' },
    { name: 'Balas (20)', kind: 'munição', price: 'T$ 20', damage: '',
      crit: '', defense: '', penalty: '',
      summary: 'Munição de arma de fogo: 20 balas (e pólvora) por T$ 20. Recarregar pistola/mosquete é ação padrão.' });
  itemFix('Adaga', { kind: 'arma simples leve', price: 'T$ 2', damage: '1d4',
    crit: '19/x2', range: 'corpo a corpo ou arremesso curto (9m)',
    summary: 'Faca afiada de perfuração: pode usar Destreza no ataque, arremessa em alcance curto e dá +5 em Ladinagem para escondê-la no corpo.' });
  itemFix('Lança', { kind: 'arma simples', damage: '1d6', crit: '20/x2',
    range: 'corpo a corpo ou arremesso curto (9m)',
    summary: 'Haste com ponta de perfuração: arma simples, arremessável em alcance curto. Não confundir com a lança montada (marcial, 1d8 x3).' });
  itemFix('Espada curta', { kind: 'arma simples leve',
    summary: 'Lâmina curta de perfuração: arma simples leve (não marcial) — todo mundo sabe usar, inclusive ladino sem proficiência marcial.' });
  itemFix('Maça', { kind: 'arma simples', price: 'T$ 12', damage: '1d8',
    crit: '20/x2', summary: 'Cabeça de metal de impacto: arma simples de uma mão, favorita de clérigos e contra esqueletos.' });
  itemFix('Arco curto', { kind: 'arma simples de distância', price: 'T$ 30',
    damage: '1d6', crit: '20/x3', range: 'médio (30m)',
    summary: 'Arco de caça, duas mãos, alcance médio. Arma simples: não exige proficiência marcial.' });
  itemFix('Arco longo', { kind: 'arma marcial de distância', price: 'T$ 100',
    damage: '1d8', crit: '20/x3', range: 'médio (30m)',
    summary: 'Arco de guerra, duas mãos, alcance médio: soma sua Força nas rolagens de dano (arco pesado de puxar).' });
  itemFix('Besta leve', { kind: 'arma simples de distância', price: 'T$ 35',
    damage: '1d8', crit: '19/x2', range: 'médio (30m)',
    summary: 'Dispara virotes com força mecânica, duas mãos. Recarregar é ação de movimento.' });
  itemFix('Besta pesada', { kind: 'arma marcial de distância', price: 'T$ 50',
    damage: '1d12', crit: '19/x2', range: 'médio (30m)',
    summary: 'Besta de cerco portátil: dano enorme, recarregar é ação padrão.' });
  itemFix('Chicote', { kind: 'arma exótica leve', price: 'T$ 2', damage: '1d3',
    crit: '20/x2', range: 'corpo a corpo (alcance maior)',
    summary: 'Arma exótica de alcance estendido: dano baixo, ótimo para desarmar e derrubar de longe.' });
  itemFix('Espada bastarda', { kind: 'arma exótica', price: 'T$ 35',
    damage: '1d10 (uma mão) / 1d12 (duas mãos)', crit: '19/x2',
    summary: 'Espada de mão e meia: exótica, dano 1d10 com uma mão ou 1d12 com as duas.' });
  itemFix('Katana', { kind: 'arma exótica', price: 'T$ 100',
    damage: '1d8 (uma mão) / 1d10 (duas mãos)', crit: '19/x2',
    summary: 'Lâmina de Tamu-ra: exótica, dano 1d8 com uma mão ou 1d10 com as duas, corte preciso.' });
  itemFix('Corrente com cravos', { name: 'Corrente de espinhos',
    kind: 'arma exótica dupla', price: 'T$ 25', damage: '2d4/2d4',
    crit: '19/x2', summary: 'Corrente com pesos espinhosos nas pontas: arma exótica dupla, 2d4 de dano em cada extremidade.' });
  itemFix('Machado grande', { name: 'Machado de guerra (duas mãos)',
    kind: 'arma marcial de duas mãos', price: 'T$ 20', damage: '1d12',
    crit: '20/x3', summary: 'Machado de guerra empunhado com as duas mãos: 1d12 de corte, crítico x3.' });
  itemFix('Rede', { kind: 'arma exótica de arremesso', price: 'T$ 20',
    range: 'curto (9m)',
    summary: 'Arma exótica de arremesso em alcance curto: enreda o alvo (preso até se libertar com teste), sem causar dano.' });
  itemFix('Pistola', { kind: 'arma de fogo', price: 'T$ 250', damage: '2d6',
    crit: '19/x3', range: 'curto (9m)',
    summary: 'Arma de fogo de uma mão, alcance curto. Recarregar é ação padrão. Exige proficiência com armas de fogo.' });
  itemFix('Mosquete', { kind: 'arma de fogo', price: 'T$ 500', damage: '2d8',
    crit: '19/x3', range: 'médio (30m)',
    summary: 'Arma de fogo longa, duas mãos, alcance médio. Recarregar é ação padrão.' });
  itemFix('Poção de cura', { name: 'Poção de curar ferimentos',
    summary: 'Poção mágica: ação padrão para beber (sacar é ação de movimento) e curar 2d8+2 PV, como a magia Curar Ferimentos.' });
  itemFix('Poção de cura maior', { catalog: true,
    summary: 'Item do catálogo CODEX: em Tormenta 20, poções mais fortes são a mesma poção de curar ferimentos com aprimoramentos (mais dados de cura), não um item separado com tabela própria.' });
  ['Arma mágica +1 a +5', 'Armadura mágica +1 a +5', 'Anel de proteção',
   'Manto da resistência', 'Botas de velocidade / voo',
   'Amuleto de saúde / força', 'Varinha mágica', 'Pergaminho mágico',
   'Mochila de carga mágica'].forEach(function (n) {
    var i = IC[n];
    if (!i) return;
    i.catalog = true;
    append(i, 'Categoria do catálogo CODEX: em Tormenta 20 itens ' +
      'superiores e mágicos funcionam por melhorias e encantos ' +
      'específicos (não pela escala +1 a +5 de outros sistemas); ' +
      'preço e efeito finais são do mestre, conforme o livro de itens.');
  });
  items.forEach(function (i) {
    if (typeof i.defense === 'string') {
      i.defense = i.defense ? parseInt(i.defense, 10) || 0 : '';
    }
    if (typeof i.penalty === 'string') {
      i.penalty = i.penalty ? parseInt(i.penalty.replace('−', '-'), 10) || 0 : '';
    }
    if (/armadura pesada/.test(i.kind || '')) i.heavy = true;
    if (/armadura/.test(i.kind || '')) {
      append(i, 'Penalidade ' + (i.penalty || 0) + ' em Acrobacia, ' +
        'Furtividade, Ladinagem e Atletismo para nadar. Vestir: ' +
        (i.heavy ? '5 minutos; dormir com ela deixa fatigado; não soma Destreza na Defesa e o deslocamento cai 3m.'
                 : 'ação completa; soma Destreza na Defesa normalmente.'));
    } else if (/escudo/.test(i.kind || '')) {
      append(i, 'Ocupa a mão do escudo; penalidade ' + (i.penalty || 0) +
        ' nas perícias afetadas por armadura.');
    } else if (/arma/.test(i.kind || '')) {
      append(i, 'Proficiência: ' +
        (/exótica/.test(i.kind) ? 'exótica (poder/origem específico)' :
         /de fogo/.test(i.kind) ? 'armas de fogo' :
         /marcial/.test(i.kind) ? 'marcial' : 'simples (todo mundo)') +
        '. Ataque com ' + (/distância|arremesso|de fogo/.test(i.kind)
          ? 'Pontaria' : 'Luta') + ' (metade do nível + atributo + treino).');
    }
  });

  // ---- Ameaças: fichas prontas aproximadas por ND (não transcrição
  // de bestiário). Perícias arredondadas; CD estimada das habilidades
  // especiais = 10 + metade do ND + atributo relevante.
  monsters.forEach(function (m) {
    m.skills = String(m.skills || '').replace(/([+-])(\d+)\.5/g,
      function (_, s, n) { return s + (Number(n) + 1); });
    var at = m.attributes || {};
    m.cd = 10 + Math.floor((m.nd || 1) / 2) +
      Math.max(at.for || 0, at.sab || 0, at.car || 0);
    var hab = (m.abilities || []).join(' ');
    m.speed = /voo|voa|flutua/i.test(hab + m.name) ? '9m, voo 12m' :
      /nada|água|mar/i.test(hab) ? '9m, natação 12m' : '9m';
    m.senses = /faro/i.test(hab) ? 'faro, visão na penumbra' :
      /morto-vivo|construto|aberr|extraplanar/.test(m.type || '')
        ? 'visão no escuro' : 'percepção comum';
    if (/morto-vivo/.test(m.type || '')) {
      m.immunities = 'veneno, doença, sono e efeitos mentais';
      m.vulnerabilities = 'magias de cura causam dano; luz sagrada';
    } else if (/construto/.test(m.type || '')) {
      m.immunities = 'veneno, doença, sono e efeitos mentais';
    } else if (/elemental do fogo/.test(m.name)) {
      m.immunities = 'fogo'; m.vulnerabilities = 'frio e água';
    } else if (/dragão/.test(m.type || '')) {
      m.resistances = 'elemento do sopro (conforme a cor)';
    }
    m.abilities = (m.abilities || []).map(function (a) {
      return /\bCD\b|Fortitude|Reflexos|Vontade/.test(a)
        ? a + ' (CD ' + m.cd + ')' : a;
    });
    append(m, 'Ficha pronta aproximada pelo ND ' + m.nd + ' (Defesa ' +
      m.defense + ', PV ' + m.hp + ', PM ' + m.pm + ', CD das ' +
      'habilidades especiais ≈ ' + m.cd + '): números de mesa para ' +
      'usar na hora, não transcrição do bestiário oficial — ajuste ' +
      'atributos, tesouro (' + (m.treasure || 'padrão') + ') e ' +
      'habilidades ao livro da sua mesa.');
    if (/equivalente/.test(m.name)) {
      append(m, 'Nome de outro sistema, mantido como equivalente: não é uma ameaça oficial de Tormenta 20 com esse nome.');
    }
  });

  // ---- Deuses: obrigação específica de cada fé. Devoto comum recebe
  // 1 poder concedido; clérigo, frade e paladino recebem 2.
  var OBLIG = {
    'Aharadak': 'Espalhar a corrupção da Tormenta; devotos "normais" praticamente não existem fora de cultos apocalípticos.',
    'Allihanna': 'Proteger a natureza selvagem; não desmatar, não caçar por esporte, não usar metal em excesso (druidas).',
    'Arsenal': 'Viver para a guerra: treinar, lutar e nunca recusar um desafio justo de combate.',
    'Azgher': 'Honrar o sol e a verdade; não mentir nem agir nas trevas contra inocentes.',
    'Hyninn': 'Trapacear com estilo: nunca recusar um golpe esperto nem entregar um comparsa.',
    'Kallyadranoch': 'Acumular poder e tesouro como um dragão; nunca se humilhar diante de mortais.',
    'Khalmyr': 'Cumprir e defender a lei; nunca mentir nem quebrar uma promessa.',
    'Lena': 'Proteger a vida: curar quem precisa, nunca matar sem necessidade extrema.',
    'Lin-Wu': 'Honra e disciplina acima de tudo; nunca desonrar a palavra, a família ou o senhor.',
    'Marah': 'Promover amor e paz; evitar violência e nunca separar quem se ama.',
    'Megalokk': 'Abraçar a fera interior: força bruta, fome e território acima de civilidade.',
    'Nimb': 'Entregar-se ao acaso: nunca planejar demais nem recusar uma aposta do destino.',
    'Oceano': 'Respeitar o mar e suas criaturas; nunca poluir as águas nem quebrar juramento de marinheiro.',
    'Ragnar': 'Respeitar os mortos e o fim natural; nunca criar nem tolerar mortos-vivos.',
    'Sszzaas': 'Traição e segredo: nunca revelar os planos do culto nem confiar de verdade em ninguém.',
    'Tanna-Toh': 'Buscar e preservar conhecimento; nunca destruir livros nem mentir sobre o que sabe.',
    'Tauron': 'Força e domínio: nunca mostrar fraqueza nem aceitar ser dominado.',
    'Tenebra': 'Guardar segredos e agir na noite; nunca expor o que as trevas escondem.',
    'Thyatis': 'Valorizar segundas chances e profecias; nunca negar redenção a quem a busca de verdade.',
    'Valkaria': 'Ambição humana: nunca aceitar limites impostos, sempre mirar mais alto.',
    'Wynna': 'Proteger a magia e quem a estuda; nunca destruir conhecimento arcano.'
  };
  gods.forEach(function (g) {
    if (OBLIG[g.name]) g.obligations = OBLIG[g.name];
    append(g, 'Devoto comum recebe 1 poder concedido desta divindade; ' +
      'clérigo, frade e paladino recebem 2. Quebrar as obrigações pode ' +
      'suspender poderes concedidos e magias até a expiação.');
  });

  // ---- Regras: textos corrigidos/completados.
  function ruleFix(name, summary) { set(UC, name, { summary: summary }); }
  ruleFix('PV e PM', 'PV inicial = PV da classe + Constituição; a cada nível seguinte, +PV/nível + Constituição (mínimo 1 PV por nível). PM = PM/nível × nível, somando o atributo-chave apenas se a classe conjura (arcanista INT ou CAR conforme o caminho, bardo CAR, clérigo/druida/frade SAB) — o paladino soma CAR pela bênção, e o inventor NÃO soma atributo-chave. Descanso de uma noite recupera 1 PV e 1 PM por nível.');
  ruleFix('Defesa', 'Defesa = 10 + Destreza + bônus de armadura + escudo + outros. Exceção: armadura pesada NÃO soma Destreza na Defesa e reduz o deslocamento em 3m. Ataque (Luta/Pontaria) que iguala ou passa a Defesa acerta.');
  ruleFix('CD de magia', 'CD para resistir = 10 + metade do nível + atributo-chave. O total de PM gasto numa magia (custo base + aprimoramentos) não pode passar seu nível na classe que concede a magia; aprimoramento que "aumenta" um efeito é cumulativo (pode repetir). Magia Ilimitada soma o atributo-chave a esse limite.');
  ruleFix('Carga e equipamento', 'Carga em espaços: capacidade normal = 10 espaços +2 por ponto positivo de Força (−1 por ponto negativo). Sobrecarregado (acima da capacidade, até o dobro): penalidade de armadura −5 nas perícias afetadas e deslocamento −3m. Penalidade de armadura vale em Acrobacia, Furtividade, Ladinagem e Atletismo para nadar; sem proficiência com a armadura/escudo, vale em todas as perícias de Força e Destreza.');
  ruleFix('Subir de nível', 'A cada nível: +PV e +PM da classe, metade do nível sobe a cada dois níveis, e um poder de classe novo (do 2º ao 20º nível; pode trocar por poder geral). Aumento de Atributo: +1 num atributo, no máximo uma vez por patamar (níveis 1–5, 6–10, 11–15, 16–20) para o mesmo atributo. Círculos novos de magia e bônus de treino (+2/+4/+6) sobem nos marcos próprios.');
  ruleFix('Origem', 'Livro básico: escolha 2 benefícios da origem (perícias treinadas e/ou poderes da lista dela) e comece com os itens dela, que não contam como benefício. Amnésico é exceção: o mestre escolhe 1 perícia + 1 poder. Origens de Heróis de Arton listam perícias e itens como benefícios: escolha 2 no total.');
  ruleFix('Devoto e obrigações', 'Devoto comum recebe 1 poder concedido da divindade; clérigo, frade e paladino recebem 2. Todos devem seguir as obrigações e proibições da fé: violá-las pode suspender poderes concedidos (e magias, para conjuradores divinos) até a expiação. Paladino que quebra o Código do Herói perde os PM até o dia seguinte.');
  ruleFix('Descanso', 'Noite de sono recupera 1 PV e 1 PM por nível. Condições ruins (fome, vigília, desconforto) recuperam metade (mínimo 1). Condições boas podem recuperar mais, a critério do mestre/livro.');
  ruleFix('Condições', 'Exemplos: abalado (−2 em testes), apavorado (foge da fonte do medo), atordoado (perde as ações), caído (−5 na Defesa contra corpo a corpo, +5 contra distância; levantar é ação de movimento), cego, desprevenido (−5 na Defesa e em Reflexos), enredado, fatigado, imobilizado, paralisado. Anote na ficha e confira a condição exata no livro.');
  rules.push(
    { name: 'Limite de PM por uso', summary: 'Numa única habilidade/magia, o total de PM gasto não passa seu nível na classe que concede a habilidade (raça/origem: nível de personagem). O custo mínimo da habilidade é sempre permitido, mesmo acima do limite, e reduções de custo nunca baixam de 1 PM. Nesta ficha (classe única), o limite exibido é o nível do personagem.' },
    { name: 'Armadura pesada', summary: 'Armadura pesada não soma Destreza na Defesa, reduz o deslocamento em 3m, leva 5 minutos para vestir e dormir com ela deixa o personagem fatigado. Marque "armadura pesada" na ficha para a Defesa calcular certo. Em Tormenta 20 só há armadura leve e pesada (não existe média).' },
    { name: 'Alcances', summary: 'Alcance curto = 9m, médio = 30m, longo = 90m. Corpo a corpo é adjacente (1,5m, mais para criaturas Grandes).' },
    { name: 'Aumento de Atributo', summary: 'Poder geral: +1 num atributo. O mesmo atributo só pode ser aumentado uma vez por patamar de nível (1–5, 6–10, 11–15, 16–20).' },
    { name: 'Tamanho', summary: 'Pequeno: +2 em Furtividade, −2 em manobras de combate. Grande: −2 em Furtividade, +2 em manobras e alcance corpo a corpo maior. Médio: sem modificadores.' });


  window.T20_DATA = {
    version: 3,
    note: 'Resumos próprios para consulta rápida; texto completo e números finais só nos livros oficiais da Jambô Editora. Ferramenta de fã, sem vínculo oficial.',
    races: races, classes: classes, origins: origins, powers: powers,
    spells: spells, items: items, monsters: monsters, gods: gods,
    rules: rules
  };
})();
