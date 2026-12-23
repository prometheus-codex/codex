// CODEX — progressão D&D 2024: espécies detalhadas, características por nível
// e escolhas de classe (subclasse, talento/Aumento de Atributo, estilo de luta,
// invocações, metamagia, manobras, especialização, maestria, magias novas).
// Resumos próprios em português; sem texto protegido copiado dos livros.
const PROGRESSION = (() => {
  // ---------- Espécies detalhadas ----------
  // size: tamanho · speed: deslocamento · darkvision · lifespan · languages
  // desc: o que a espécie é/faz · traits: [nome, o que faz] · lineages: detalhe
  const SPECIES_DETAIL = {
    'Humano': { size:'Médio (1,5–1,9 m)', speed:'9 m', darkvision:'—', lifespan:'até ~80 anos', languages:'Comum + 1 idioma à escolha',
      desc:'A espécie mais adaptável: sem dom sobrenatural fixo, o humano compensa com versatilidade — uma perícia extra, um talento de origem extra e Inspiração Heroica todo dia. Ótimo para qualquer classe.',
      traits:[['Versátil','Você ganha um talento de origem extra à escolha (além do talento do antecedente).'],
        ['Habilidoso','Proficiência em uma perícia extra à sua escolha.'],
        ['Inspiração Heroica','Após cada descanso longo, você ganha Inspiração Heroica: gaste para rerrolar um teste de d20 e ficar com o novo resultado.']],
      lineages:{} },
    'Elfo': { size:'Médio (1,5–1,9 m)', speed:'9 m', darkvision:'18 m', lifespan:'até ~750 anos', languages:'Comum e Élfico',
      desc:'Povo feérico de vida longa, sentidos afiados e magia de linhagem. Em vez de dormir, entra em transe por 4 horas e resiste a encantos. A linhagem define a magia que ele carrega.',
      traits:[['Visão no Escuro','Enxerga na penumbra como se fosse luz plena e na escuridão como penumbra, até 18 m (sem distinguir cores no escuro).'],
        ['Ancestral Feérico','Vantagem em testes de resistência para evitar ou encerrar a condição Enfeitiçado; magia não pode colocá-lo para dormir.'],
        ['Sentidos Aguçados','Proficiência em Intuição, Percepção ou Sobrevivência (escolha uma).'],
        ['Transe','Você não precisa dormir: medita em transe por 4 horas e acorda descansado como após 8 horas de sono; magia não pode colocá-lo para dormir.']],
      lineages:{
        'Drow':{desc:'Elfo do Subterrâneo, ligado à escuridão e à magia sombria.',traits:[['Magia Drow','Truque Globos de Luz; no 3º nível, Fogo Feérico 1×/descanso longo; no 5º, Escuridão 1×/descanso longo. Inteligência, Sabedoria ou Carisma conjura (escolha na criação).'],['Visão no Escuro Superior','Sua visão no escuro alcança 36 m.']]},
        'Alto Elfo':{desc:'Elfo da magia arcana clássica, que troca de truque a cada descanso.',traits:[['Magia de Alto Elfo','Truque Prestidigitação (pode trocar por outro truque de mago a cada descanso longo); no 3º nível, Detectar Magia 1×/descanso longo; no 5º, Passo Nebuloso 1×/descanso longo.']]},
        'Elfo da Floresta':{desc:'Elfo das matas, rápido e difícil de rastrear.',traits:[['Magia da Floresta','Truque Arte Druídica; no 3º nível, Passos Longos 1×/descanso longo; no 5º, Passar sem Rastro 1×/descanso longo.'],['Pés Ligeiros','Seu deslocamento aumenta para 10,5 m.']]},
      } },
    'Anão': { size:'Médio (1,2–1,5 m)', speed:'9 m', darkvision:'36 m', lifespan:'até ~350 anos', languages:'Comum e Anão',
      desc:'Povo das montanhas, duro como a pedra que minera: resiste a veneno, enxerga longe no escuro, sente a estrutura da pedra e ganha +1 PV por nível. A armadura pesada não o atrasa.',
      traits:[['Visão no Escuro','Enxerga na penumbra como luz plena e na escuridão como penumbra, até 36 m.'],
        ['Resistência Anã','Resistência a dano de veneno e vantagem em testes de resistência para evitar ou encerrar a condição Envenenado.'],
        ['Tenacidade Anã','Seu PV máximo aumenta em 1 por nível (inclusive nos níveis futuros).'],
        ['Faro para Pedra','Como ação bônus, ganha Tremorsense (perceber vibrações no solo) de 18 m por 10 minutos em superfícies de pedra, um número de vezes igual à proficiência por descanso longo.']],
      lineages:{} },
    'Halfling': { size:'Pequeno (0,6–0,9 m)', speed:'9 m', darkvision:'—', lifespan:'até ~150 anos', languages:'Comum e Halfling',
      desc:'Pequeno, ágil e absurdamente sortudo: rerrola os 1s dos dados, não se assusta fácil e atravessa o espaço de criaturas maiores. Esconde-se atrás de aliados.',
      traits:[['Sortudo','Ao rolar 1 num teste de d20, rerrola o dado e usa o novo resultado.'],
        ['Bravo','Vantagem em testes de resistência para evitar ou encerrar a condição Amedrontado.'],
        ['Agilidade Halfling','Você pode se mover pelo espaço de qualquer criatura maior que você, mas não pode parar nele.'],
        ['Furtivo por Natureza','Você pode tentar se esconder mesmo só obscurecido por uma criatura pelo menos um tamanho maior.']],
      lineages:{} },
    'Gnomo': { size:'Pequeno (0,9–1,2 m)', speed:'9 m', darkvision:'18 m', lifespan:'até ~425 anos', languages:'Comum e Gnômico',
      desc:'Inventor curioso de mente blindada: vantagem nas resistências mentais e uma magia de linhagem — ilusão e conversa com animais (floresta) ou truques de oficina (rochas).',
      traits:[['Visão no Escuro','Enxerga na penumbra como luz plena e na escuridão como penumbra, até 18 m.'],
        ['Astúcia Gnômica','Vantagem em testes de resistência de Inteligência, Sabedoria e Carisma.']],
      lineages:{
        'Gnomo da Floresta':{desc:'Gnomo das matas, ilusionista e amigo dos bichos.',traits:[['Magia da Floresta','Truque Ilusão Menor; Falar com Animais sempre preparado, conjurável sem espaço um número de vezes igual à proficiência por descanso longo.']]},
        'Gnomo das Rochas':{desc:'Gnomo de oficina, cheio de engenhocas.',traits:[['Magia das Rochas','Truques Consertar e Prestidigitação; com Prestidigitação, cria um dispositivo mecânico minúsculo (relógio, isqueiro ou caixa de música) que dura 8 horas.']]},
      } },
    'Meio-Orc': { size:'Médio (1,7–2,0 m)', speed:'9 m', darkvision:'36 m', lifespan:'até ~75 anos', languages:'Comum e Órquico',
      desc:'Força e teimosia órquicas: enxerga longe no escuro, dispara em adrenalina com PV temporários e, uma vez por descanso longo, se recusa a cair ficando com 1 PV.',
      traits:[['Visão no Escuro','Enxerga na penumbra como luz plena e na escuridão como penumbra, até 36 m.'],
        ['Resistência Implacável','Quando um dano o derrubaria a 0 PV sem matá-lo, você fica com 1 PV. Uma vez por descanso longo.'],
        ['Disparada Adrenal','Como ação bônus, usa Disparada e ganha PV temporários iguais à sua proficiência, um número de vezes igual à proficiência por descanso longo.']],
      lineages:{} },
    'Tiefling': { size:'Médio (1,5–1,9 m)', speed:'9 m', darkvision:'18 m', lifespan:'até ~100 anos', languages:'Comum e Infernal',
      desc:'Herdeiro de um legado dos planos inferiores: chifres, cauda e magia ligada ao plano do ancestral — abissal (veneno), ctônico (morte) ou infernal (fogo). Presença sobrenatural intimida ou encanta.',
      traits:[['Visão no Escuro','Enxerga na penumbra como luz plena e na escuridão como penumbra, até 18 m.'],
        ['Presença Sobrenatural','Proficiência em Intimidação ou Persuasão (escolha uma).'],
        ['Legado Ínfero','Resistência e magias conforme a linhagem: truque na criação, magia de 2º nível no 3º nível e de 3º nível no 5º, cada uma 1×/descanso longo sem espaço.']],
      lineages:{
        'Abissal':{desc:'Legado do Abismo demoníaco: veneno e caos.',traits:[['Resistência Abissal','Resistência a dano de veneno.'],['Magia Abissal','Truque Rajada de Veneno; 3º nível: Raio de Enfraquecimento; 5º nível: Segurar Pessoa.']]},
        'Ctônico':{desc:'Legado de Hades/Gehenna: morte e sombras.',traits:[['Resistência Ctônica','Resistência a dano necrótico.'],['Magia Ctônica','Truque Toque Gélido; 3º nível: Falsa Vida; 5º nível: Raio do Enfraquecimento (enfeeblement).']]},
        'Infernal':{desc:'Legado dos Nove Infernos: fogo e barganha.',traits:[['Resistência Infernal','Resistência a dano de fogo.'],['Magia Infernal','Truque Taumaturgia; 3º nível: Repreensão Infernal; 5º nível: Escuridão.']]},
      } },
    'Draconato': { size:'Médio (1,7–2,0 m)', speed:'9 m', darkvision:'18 m', lifespan:'até ~80 anos', languages:'Comum e Dracônico',
      desc:'Descendente de dragões: sopra o elemento do ancestral, resiste a esse dano e, no 5º nível, abre asas espectrais e voa por 10 minutos. A cor do ancestral define o elemento.',
      traits:[['Visão no Escuro','Enxerga na penumbra como luz plena e na escuridão como penumbra, até 18 m.'],
        ['Sopro','Ao atacar, pode trocar um ataque por um sopro elemental em cone de 4,5 m: resistência de Destreza (CD 8 + Constituição + proficiência); quem falha sofre dano do tipo ancestral (1d10; 2d10 no 5º nível, 3d10 no 11º, 4d10 no 17º), metade se passar. Usos iguais à proficiência por descanso longo.'],
        ['Resistência a Dano','Resistência ao tipo de dano do seu ancestral dracônico.'],
        ['Voo Dracônico (5º nível)','Como ação bônus, abre asas espectrais e ganha deslocamento de voo igual ao seu deslocamento por 10 minutos, 1×/descanso longo.']],
      lineages:Object.fromEntries(['Preto (ácido)','Azul (relâmpago)','Latão (fogo)','Bronze (relâmpago)','Cobre (ácido)','Dourado (fogo)','Verde (veneno)','Vermelho (fogo)','Prata (frio)','Branco (frio)']
        .map(n => [n, { desc:'Ancestral ' + n.toLowerCase() + ': sopro e resistência desse elemento.', traits:[] }])) },
    'Aasimar': { size:'Médio (1,5–1,9 m)', speed:'9 m', darkvision:'18 m', lifespan:'até ~160 anos', languages:'Comum e Celestial',
      desc:'Tocados pelo plano celestial: resistem a dano necrótico e radiante, curam com as mãos, carregam luz e, no 3º nível, se revelam em forma celestial radiante ou sombria.',
      traits:[['Visão no Escuro','Enxerga na penumbra como luz plena e na escuridão como penumbra, até 18 m.'],
        ['Resistência Celestial','Resistência a dano necrótico e radiante.'],
        ['Mãos Curativas','Como ação de Magia, toca uma criatura e restaura PV iguais à soma de dados d4 em número igual ao seu bônus de proficiência, 1×/descanso longo.'],
        ['Portador da Luz','Você conhece o truque Luz (Carisma conjura).'],
        ['Revelação Celestial (3º nível)','Como ação bônus, transforma-se por 1 minuto (encerra sem ação), 1×/descanso longo, escolhendo a forma a cada uso. Uma vez por turno, ao causar dano com ataque ou magia, causa dano extra igual à proficiência (necrótico na Mortalha Necrótica, radiante nas outras). Asas Celestiais: voo igual ao seu deslocamento. Resplendor Interior: luz plena em 3 m (penumbra por mais 3 m) e, no fim de cada turno seu, inimigos a até 3 m sofrem dano radiante igual à proficiência. Mortalha Necrótica: criaturas que não sejam suas aliadas a até 3 m fazem resistência de Carisma (CD 8 + Carisma + proficiência) ou ficam Amedrontadas até o fim do próximo turno delas.']],
      lineages:{} },
    'Golias': { size:'Médio (2,1–2,4 m)', speed:'10,5 m', darkvision:'—', lifespan:'até ~80 anos', languages:'Comum e Gigante',
      desc:'Descendente de gigantes, enorme e rápido: o dom do ancestral gigante dá um truque de batalha conforme a linhagem, porte poderoso para carregar e agarrar, e forma grande no 5º nível.',
      traits:[['Dom do Ancestral Gigante','Um benefício conforme a linhagem (veja abaixo), utilizável um número de vezes igual à proficiência por descanso longo.'],
        ['Forma Grande (5º nível)','Como ação bônus, cresce para tamanho Grande por 10 minutos (vantagem em Força, +3 m de deslocamento), 1×/descanso longo.'],
        ['Porte Poderoso','Vantagem para encerrar a condição Agarrado e conta como um tamanho maior para carga e para empurrar/arrastar/levantar.']],
      lineages:{
        'Colina':{desc:'Ancestral gigante da colina: derruba quem acerta.',traits:[['Derrubar','Ao acertar um ataque, pode deixar o alvo Caído (se for Grande ou menor).']]},
        'Fogo':{desc:'Ancestral gigante do fogo: dano extra flamejante.',traits:[['Queimadura do Fogo','Ao acertar um ataque, causa +1d10 de dano de fogo.']]},
        'Gelo':{desc:'Ancestral gigante do gelo: frio que atrasa.',traits:[['Gelo Atrasante','Ao acertar um ataque, causa +1d6 de dano de frio e reduz o deslocamento do alvo em 3 m até seu próximo turno.']]},
        'Nuvem':{desc:'Ancestral gigante das nuvens: passos de névoa.',traits:[['Salto da Nuvem','Como ação bônus, teleporta-se até 9 m para um espaço desocupado que possa ver.']]},
        'Pedra':{desc:'Ancestral gigante da pedra: pele que aguenta o golpe.',traits:[['Resistência da Pedra','Ao sofrer dano, usa a reação para reduzir esse dano em 1d12 + Constituição.']]},
        'Tempestade':{desc:'Ancestral gigante da tempestade: trovão que revida.',traits:[['Trovão da Tempestade','Ao sofrer dano de uma criatura a até 18 m, usa a reação para causar 1d8 de dano trovejante nela.']]},
      } },
  };

  // ---------- Características de classe por nível (resumo próprio) ----------
  const ASI = ['Aumento de Atributo ou Talento','Escolha um talento (geral, ou dádiva épica no 19º) ou aumente atributos: +2 em um ou +1 em dois (máx. 20).'];
  const SUB = ['Subclasse','Escolha a subclasse da sua classe e ganhe as características dela deste nível.'];
  const CLASS_FEATURES = {
    'Artífice':{1:[['Conjuração','Magias de artífice com Inteligência; truques e magias preparadas da lista.'],['Magia de Funileiro','Truques e truques de oficina com ferramentas de funileiro.']],
      2:[['Replicar Item Mágico','Conhece 4 planos de itens mágicos (5 no 6º, 6 no 10º, 7 no 14º, 8 no 18º). Ao fim de um descanso longo, cria itens replicados a partir dos planos: 2 ativos (3 no 6º, 4 no 10º, 5 no 14º, 6 no 18º). Item replicado exige sintonia se o item original exigir.']],
      3:[SUB],4:[ASI],5:[['Característica de subclasse','A subclasse avança (5º nível).']],
      6:[['Funileiro de Itens Mágicos','Conhece 5 planos e mantém 3 itens replicados ativos. Como ação de Magia, pode drenar um item mágico que você replicou para recuperar um espaço de magia gasto (o item perde a magia).']],7:[['Lampejo de Genialidade','Reação: soma o modificador de Inteligência a um teste de atributo ou resistência seu ou de uma criatura a até 9 m. Usos = modificador de Inteligência por descanso longo.']],
      8:[ASI],9:[['Característica de subclasse','A subclasse avança (9º nível).']],10:[['Adepto de Itens Mágicos','Pode sintonizar até quatro itens mágicos. Fabricar item mágico comum custa metade do ouro e um quarto do tempo.']],
      11:[['Item Armazenador de Magia','Ao fim de um descanso longo, guarda uma magia de artífice de 1º ou 2º nível com tempo de conjuração de uma ação numa arma simples/marcial ou foco de conjuração. Quem empunha o item pode conjurar a magia usando seu modificador de Inteligência, um número de vezes igual ao dobro dele.']],12:[ASI],
      13:[['Magias de 4º nível','Espaço de 4º nível e 11 magias preparadas.']],
      14:[['Artifício Avançado','Pode sintonizar até cinco itens mágicos, conhece 7 planos, mantém 5 itens replicados e aprende um quarto truque.']],
      15:[['Característica de subclasse','A subclasse avança (15º nível).']],16:[ASI],
      17:[['Magias de 5º nível','Espaço de 5º nível e 14 magias preparadas.']],
      18:[['Mestre de Itens Mágicos','Pode sintonizar até seis itens mágicos ao mesmo tempo, conhece 8 planos e mantém 6 itens replicados.']],19:[ASI],
      20:[['Alma do Artífice','Bônus em resistências por item sintonizado e evita cair a 0 PV gastando uma infusão.']]},
    'Bárbaro':{1:[['Fúria','Ação bônus (sem armadura pesada): resistência a dano de concussão, cortante e perfurante, dano extra em ataques corpo a corpo com Força (+2; +3 no 9º, +4 no 16º) e vantagem em testes e resistências de Força. Dura 10 minutos; termina antes se você ficar Incapacitado ou vestir armadura pesada, e a cada turno você a mantém atacando uma criatura hostil, forçando uma resistência ou gastando a ação bônus. Usos por descanso longo: 2 (3 no 3º, 4 no 6º, 5 no 12º, 6 no 17º).'],['Defesa sem Armadura','Sem armadura, CA = 10 + Destreza + Constituição (escudo pode).'],['Maestria em Armas','Propriedade de maestria de 2 armas simples/marciais.']],
      2:[['Sentido de Perigo','Vantagem em resistências de Destreza contra efeitos que você vê.'],['Ataque Imprudente','Vantagem nos seus ataques com Força neste turno; ataques contra você com vantagem até o próximo turno.']],
      3:[SUB,['Conhecimento Primal','Proficiência extra e pode usar Força em certas perícias durante a Fúria.']],4:[ASI,['Maestria em Armas (3)','Maestria de uma terceira arma.']],
      5:[['Ataque Extra','Dois ataques ao usar a ação Atacar.'],['Movimento Rápido','+3 m de deslocamento sem armadura pesada.']],
      6:[['Característica de subclasse','A subclasse avança (6º nível).']],7:[['Instinto Selvagem','Vantagem na Iniciativa.'],['Bote Instintivo','Ao entrar em Fúria, move-se metade do deslocamento como parte da ação bônus.']],
      8:[ASI],9:[['Golpe Brutal','Ao usar Ataque Imprudente e acertar com Força, pode abrir mão da vantagem nesse ataque para causar +1d10 de dano do tipo da arma e aplicar um efeito: Golpe Poderoso (empurra o alvo 4,5 m e você pode se mover metade do deslocamento atrás dele sem provocar ataques de oportunidade) ou Golpe nos Tendões (deslocamento do alvo −4,5 m até o início do seu próximo turno).']],
      10:[['Característica de subclasse','A subclasse avança (10º nível).'],['Maestria em Armas (4)','Maestria de uma quarta arma.']],
      11:[['Fúria Implacável','Ao cair a 0 PV em Fúria, resistência de Constituição para ficar com PV em vez de cair.']],12:[ASI],
      13:[['Golpe Brutal Aprimorado','Dois efeitos novos para o Golpe Brutal: Golpe Atordoante (o alvo tem desvantagem na próxima resistência que fizer antes do início do seu próximo turno) e Golpe Dilacerante (o próximo ataque de um aliado contra o alvo tem vantagem).']],14:[['Característica de subclasse','A subclasse avança (14º nível).']],
      15:[['Fúria Persistente','Recupera todos os usos de Fúria ao rolar Iniciativa (1×/descanso longo) e a Fúria dura 10 minutos.']],16:[ASI],
      17:[['Golpe Brutal Aprimorado (maior)','Golpe Brutal causa +2d10 de dano extra e pode aplicar dois efeitos diferentes no mesmo golpe.']],
      18:[['Poder Indomável','Num teste de Força, se o resultado for menor que seu valor de Força, use o valor de Força.']],19:[ASI],
      20:[['Campeão Primal','Força e Constituição +4 (máx. 25).']]},
    'Bardo':{1:[['Inspiração de Bardo','Ação bônus: dado de inspiração (d6, cresce) para um aliado somar num teste; usos = Carisma por descanso longo.'],['Conjuração','Magias de bardo com Carisma.']],
      2:[['Pau para Toda Obra','Metade da proficiência em testes de atributo sem proficiência.'],['Especialização','Expertise (proficiência dobrada) em 2 perícias.']],
      3:[SUB],4:[ASI],5:[['Fonte de Inspiração','Inspiração de Bardo volta em descanso curto e pode gastar espaço de magia para recuperar uso.']],
      6:[['Característica de subclasse','A subclasse avança (6º nível).']],7:[['Contraencanto','Reação: refaz resistência contra Amedrontado/Enfeitiçado para você ou aliado próximo.']],
      8:[ASI],9:[['Especialização (mais 2)','Expertise em mais 2 perícias.']],
      10:[['Segredos Mágicos','Ao preparar magias, pode escolher de qualquer lista (Bardo, Clérigo, Druida, Mago).']],
      11:[['Magias de 6º nível','Espaço de 6º nível e 16 magias preparadas.']],12:[ASI],
      13:[['Magias de 7º nível','Espaço de 7º nível e 17 magias preparadas.']],14:[['Característica de subclasse','A subclasse avança (14º nível).']],
      15:[['Magias de 8º nível','Espaço de 8º nível e 18 magias preparadas.']],16:[ASI],
      17:[['Magias de 9º nível','Espaço de 9º nível e 19 magias preparadas.']],
      18:[['Inspiração Superior','Ao rolar Iniciativa sem usos, recupera 2 usos de Inspiração.']],19:[ASI],
      20:[['Palavras da Criação','Palavra de Poder: Matar/Curar afetam um segundo alvo próximo.']]},
    'Bruxo':{1:[['Invocações Místicas','Escolha 1 invocação (mais nos níveis seguintes; pode trocar ao subir de nível).'],['Magia de Pacto','Espaços de pacto que voltam em descanso curto, todos do mesmo nível.']],
      2:[['Astúcia Mística','Ritual de 1 minuto para recuperar metade dos espaços de pacto, 1×/descanso longo.']],
      3:[SUB],4:[ASI],5:[['Pacto mais forte','Espaços de pacto sobem para o 3º nível e você conhece 5 invocações.']],6:[['Característica de subclasse','A subclasse avança (6º nível).']],7:[['Pacto mais forte','Espaços de pacto sobem para o 4º nível e você conhece 6 invocações.']],8:[ASI],
      9:[['Contatar Patrono','Contato Extraplanar com o patrono sempre preparado, 1×/descanso longo sem espaço.']],
      10:[['Característica de subclasse','A subclasse avança (10º nível).']],
      11:[['Arcano Místico (6º)','Uma magia de 6º nível conjurável 1×/descanso longo sem espaço.']],12:[ASI],
      13:[['Arcano Místico (7º)','Uma magia de 7º nível 1×/descanso longo.']],
      14:[['Característica de subclasse','A subclasse avança (14º nível).']],
      15:[['Arcano Místico (8º)','Uma magia de 8º nível 1×/descanso longo.']],16:[ASI],
      17:[['Arcano Místico (9º)','Uma magia de 9º nível 1×/descanso longo.']],
      18:[['Invocações Místicas (10)','Você conhece 10 invocações no total.']],19:[ASI],
      20:[['Mestre Sobrenatural','Astúcia Mística recupera todos os espaços de pacto.']]},
    'Clérigo':{1:[['Conjuração','Magias de clérigo com Sabedoria; prepara da lista inteira.'],['Ordem Divina','Escolha Protetor (armadura pesada e armas marciais) ou Taumaturgo (truque extra e bônus em Arcanismo/Religião).']],
      2:[['Canalizar Divindade','Expulsar Mortos-Vivos e Centelha Divina (cura ou dano radiante/necrótico); usos por descanso curto.']],
      3:[SUB],4:[ASI],5:[['Queimar Mortos-Vivos','Expulsar Mortos-Vivos também causa dano radiante.']],
      6:[['Característica de subclasse','A subclasse avança (6º nível).']],
      7:[['Golpes Abençoados','Escolha: +1d8 radiante nos ataques com arma ou +Sabedoria no dano dos truques.']],8:[ASI],
      10:[['Intervenção Divina','Conjura uma magia de clérigo de até 5º nível sem espaço nem componentes, 1×/descanso longo.']],
      9:[['Magias de 5º nível','Espaço de 5º nível e 14 magias preparadas.']],
      11:[['Magias de 6º nível','Espaço de 6º nível e 16 magias preparadas.']],12:[ASI],
      13:[['Magias de 7º nível','Espaço de 7º nível e 17 magias preparadas.']],14:[['Golpes Abençoados Aprimorados','Ao causar dano com Golpes Abençoados, você ou um aliado a até 18 m ganha PV temporários iguais ao dobro do modificador de Sabedoria.']],
      15:[['Magias de 8º nível','Espaço de 8º nível e 18 magias preparadas.']],16:[ASI],
      17:[['Característica de subclasse','A subclasse avança (17º nível).'],['Magias de 9º nível','Espaço de 9º nível e 19 magias preparadas.']],
      18:[['Canalizar Divindade (4 usos)','Quatro usos de Canalizar Divindade (recupera 1 em descanso curto, todos em descanso longo).']],19:[ASI],
      20:[['Intervenção Divina Maior','Intervenção Divina pode ser Desejo, com recarga maior.']]},
    'Druida':{1:[['Conjuração','Magias de druida com Sabedoria; prepara da lista inteira.'],['Idioma Druídico','Fala o idioma secreto dos druidas e conhece Falar com Animais.'],['Ordem Primal','Escolha Mago (truque extra e bônus em Arcanismo/Natureza) ou Guardião (armadura média e armas marciais).']],
      2:[['Forma Selvagem','Transforma-se em fera conhecida; usos por descanso curto, PV temporários.'],['Companheiro Selvagem','Conjura Encontrar Familiar gastando um uso de Forma Selvagem.']],
      3:[SUB],4:[ASI],5:[['Ressurgimento Selvagem','Gasta espaço de magia para recuperar Forma Selvagem e vice-versa.']],
      6:[['Característica de subclasse','A subclasse avança (6º nível).']],
      7:[['Fúria Elemental','Escolha: +1d8 elemental nos ataques com arma ou +Sabedoria no dano dos truques.']],8:[ASI],
      9:[['Magias de 5º nível','Espaço de 5º nível e 14 magias preparadas.']],10:[['Característica de subclasse','A subclasse avança (10º nível).']],
      11:[['Magias de 6º nível','Espaço de 6º nível e 16 magias preparadas.']],12:[ASI],
      13:[['Magias de 7º nível','Espaço de 7º nível e 17 magias preparadas.']],14:[['Característica de subclasse','A subclasse avança (14º nível).']],
      15:[['Fúria Elemental Aprimorada','Ao causar dano com Fúria Elemental, você ou um aliado a até 18 m ganha PV temporários iguais ao dobro do modificador de Sabedoria.']],16:[ASI],
      17:[['Magias de 9º nível','Espaço de 9º nível, 19 magias preparadas e 4 usos de Forma Selvagem.']],
      18:[['Magias de Fera','Conjura magias mesmo em Forma Selvagem (componentes materiais só se a forma puder segurá-los).']],19:[ASI],
      20:[['Arquidruida','Forma Selvagem ilimitada e converte usos em espaços de magia.']]},
    'Feiticeiro':{1:[['Conjuração','Magias de feiticeiro com Carisma.'],['Feitiçaria Inata','Ação bônus por 1 minuto: CD das magias +1 e vantagem em ataques de magia; 2×/descanso longo.']],
      2:[['Fonte de Magia','Pontos de Feitiçaria = nível; converte pontos em espaços e vice-versa.'],['Metamagia','Escolha 2 opções de metamagia (mais no 10º e 17º).']],
      3:[SUB],4:[ASI],5:[['Restauração Feiticeira','Recupera pontos de feitiçaria num descanso curto, 1×/descanso longo.']],
      6:[['Característica de subclasse','A subclasse avança (6º nível).']],
      7:[['Encarnar Feitiçaria','Gasta 2 pontos para ativar Feitiçaria Inata sem usos restantes.']],8:[ASI],
      9:[['Magias de 5º nível','Espaço de 5º nível e 14 magias preparadas.']],
      10:[['Metamagia (mais 2)','Aprende mais duas opções de metamagia (4 no total).']],
      11:[['Magias de 6º nível','Espaço de 6º nível e 16 magias preparadas.']],12:[ASI],
      13:[['Magias de 7º nível','Espaço de 7º nível e 17 magias preparadas.']],
      14:[['Característica de subclasse','A subclasse avança (14º nível).']],
      15:[['Magias de 8º nível','Espaço de 8º nível e 18 magias preparadas.']],16:[ASI],
      17:[['Metamagia (mais 2)','Aprende mais duas opções de metamagia (6 no total) e ganha espaço de 9º nível.']],
      18:[['Característica de subclasse','A subclasse avança (18º nível).']],19:[ASI],
      20:[['Apoteose Arcana','Uma opção de metamagia por turno sem gastar pontos durante a Feitiçaria Inata.']]},
    'Guerreiro':{1:[['Estilo de Luta','Escolha um estilo de luta (talento).'],['Retomar o Fôlego','Ação bônus: cura 1d10 + nível; usos por descanso curto.'],['Maestria em Armas','Maestria de 3 armas simples/marciais.']],
      2:[['Surto de Ação','Uma ação extra no turno, 1×/descanso curto.'],['Mente Tática','Gasta Retomar o Fôlego para somar 1d10 num teste de atributo que falhou.']],
      3:[SUB],4:[ASI,['Maestria em Armas (4)','Maestria de uma quarta arma.']],
      5:[['Ataque Extra','Dois ataques ao usar a ação Atacar.'],['Deslocamento Tático','Ao usar Retomar o Fôlego, move-se metade do deslocamento sem provocar ataques de oportunidade.']],
      6:[ASI],7:[['Característica de subclasse','A subclasse avança (7º nível).']],8:[ASI],
      9:[['Indomável','Ao falhar num teste de resistência, refaz a rolagem somando seu nível de guerreiro ao novo resultado (usa o novo resultado). 1×/descanso longo (2 no 13º, 3 no 17º).'],['Mestre Tático','Ao atacar com arma de maestria, pode trocar a propriedade por Empurrar, Derrubar ou Lento.']],
      10:[['Característica de subclasse','A subclasse avança (10º nível).'],['Maestria em Armas (5)','Maestria de uma quinta arma.']],
      11:[['Dois Ataques Extras','Três ataques ao usar a ação Atacar.']],12:[ASI],
      13:[['Indomável (2 usos)','Indomável duas vezes por descanso longo.'],['Ataques Estudados','Vantagem no próximo ataque contra criatura que você errou neste turno.']],
      14:[ASI],15:[['Característica de subclasse','A subclasse avança (15º nível).']],
      16:[ASI,['Maestria em Armas (6)','Maestria de uma sexta arma.']],
      17:[['Surto de Ação (2 usos)','Surto de Ação duas vezes por descanso curto.'],['Indomável (3 usos)','Indomável três vezes por descanso longo.']],
      18:[['Característica de subclasse','A subclasse avança (18º nível).']],19:[ASI],
      20:[['Três Ataques Extras','Quatro ataques ao usar a ação Atacar.']]},
    'Ladino':{1:[['Especialização','Expertise (proficiência dobrada) em 2 perícias.'],['Ataque Furtivo','+1d6 de dano (cresce) uma vez por turno com vantagem ou aliado adjacente ao alvo, arma de acuidade/à distância.'],['Gíria de Ladrão','Idioma secreto e um idioma extra.'],['Maestria em Armas','Maestria de 2 armas.']],
      2:[['Ação Astuta','Ação bônus para Disparada, Desengajar ou Esconder.']],
      3:[SUB,['Mira Firme','Ação bônus: vantagem no próximo ataque se não se mover.']],4:[ASI],
      5:[['Golpe Astuto','Ao causar Ataque Furtivo, pode abrir mão de dados de dano dele por efeitos (a CD é 8 + Destreza + proficiência): Veneno (1d6: resistência de Constituição ou Envenenado por 1 minuto), Derrubar (1d6: resistência de Destreza ou Caído, alvo Grande ou menor) e Retirar-se (1d6: move-se até metade do deslocamento sem provocar ataques de oportunidade).'],['Esquiva Sobrenatural','Reação: metade do dano de um ataque que você vê.']],
      6:[['Especialização (mais 2)','Expertise em mais 2 perícias.']],
      7:[['Evasão','Dano nenhum em resistência de Destreza bem-sucedida (metade se falhar).'],['Talento Confiável','Em perícias com proficiência, resultado 9 ou menos no d20 vira 10.']],
      8:[ASI],9:[['Característica de subclasse','A subclasse avança (9º nível).']],10:[ASI],
      11:[['Golpe Astuto Aprimorado','Aplica dois efeitos de Golpe Astuto no mesmo ataque.']],12:[ASI],
      13:[['Característica de subclasse','A subclasse avança (13º nível).']],
      14:[['Golpes Pérfidos','Novos efeitos de Golpe Astuto (aturdir, cegar, nocautear).']],
      15:[['Mente Escorregadia','Proficiência em resistências de Sabedoria e Carisma.']],16:[ASI],
      17:[['Característica de subclasse','A subclasse avança (17º nível).']],
      18:[['Elusivo','Nenhum ataque contra você tem vantagem enquanto você não estiver Incapacitado.']],19:[ASI],
      20:[['Golpe de Sorte','Transforma um teste de d20 que falhou em 20, 1×/descanso curto ou longo.']]},
    'Mago':{1:[['Conjuração','Magias de mago com Inteligência; grimório com 6 magias de 1º nível, prepara da lista do grimório.'],['Recuperação Arcana','Num descanso curto, recupera espaços de magia somando metade do nível, 1×/dia.'],['Adepto Ritual','Conjura magias de ritual do grimório sem prepará-las.']],
      2:[['Erudito','Expertise em uma perícia acadêmica (Arcanismo, História, Investigação, Medicina, Natureza ou Religião).']],
      3:[SUB],4:[ASI],5:[['Memorizar Magia','Num descanso curto, troca uma magia preparada por outra do grimório.']],
      6:[['Característica de subclasse','A subclasse avança (6º nível).']],7:[['Magias de 4º nível','Espaço de 4º nível, 11 magias preparadas e +2 magias no grimório.']],8:[ASI],
      9:[['Magias de 5º nível','Espaço de 5º nível, 14 magias preparadas e +2 magias no grimório.']],10:[['Característica de subclasse','A subclasse avança (10º nível).']],
      11:[['Magias de 6º nível','Espaço de 6º nível, 16 magias preparadas e +2 magias no grimório.']],12:[ASI],
      13:[['Magias de 7º nível','Espaço de 7º nível, 17 magias preparadas e +2 magias no grimório.']],14:[['Característica de subclasse','A subclasse avança (14º nível).']],
      15:[['Magias de 8º nível','Espaço de 8º nível, 19 magias preparadas e +2 magias no grimório.']],16:[ASI],
      17:[['Magias de 9º nível','Espaço de 9º nível, 22 magias preparadas e +2 magias no grimório.']],
      18:[['Maestria de Magias','Uma magia de 1º e uma de 2º nível conjuráveis sem espaço.']],19:[ASI],
      20:[['Magias Assinatura','Duas magias de 3º nível sempre preparadas, cada uma grátis 1×/descanso curto ou longo.']]},
    'Monge':{1:[['Artes Marciais','Ataques desarmados e armas de monge usam Destreza, dano 1d6 (cresce), ataque desarmado extra na ação bônus.'],['Defesa sem Armadura','Sem armadura nem escudo, CA = 10 + Destreza + Sabedoria.']],
      2:[['Foco do Monge','Pontos de Foco = nível de monge, voltam em descanso curto. Rajada de Golpes (1 ponto, ação bônus: dois ataques desarmados), Defesa Paciente (ação bônus: Desengajar grátis, ou gaste 1 ponto para também Esquivar) e Passo do Vento (ação bônus: Disparada grátis, ou gaste 1 ponto para também Desengajar; salto dobrado no turno).'],['Movimento sem Armadura','Deslocamento +3 m (cresce) sem armadura nem escudo.'],['Metabolismo Incomum','Ao rolar Iniciativa, recupera todos os Pontos de Foco e cura, 1×/descanso longo.']],
      3:[SUB,['Desviar Ataques','Reação, quando um ataque acerta você e o dano inclui concussão, cortante ou perfurante: reduz o dano total em 1d10 + Destreza + nível de monge. Se reduzir a 0, pode gastar 1 Ponto de Foco para redirecionar: ataque desarmado contra criatura a até 1,5 m (ataque corpo a corpo) ou a até 18 m sem cobertura total (ataque à distância), causando dano igual a dois dados de Artes Marciais + Destreza.']],4:[ASI,['Queda Lenta','Reação: reduz dano de queda em 5× o nível.']],
      5:[['Ataque Extra','Dois ataques ao usar a ação Atacar.'],['Golpe Atordoante','Gasta Foco ao acertar: resistência de Constituição ou Atordoado.']],
      6:[['Característica de subclasse','A subclasse avança (6º nível).'],['Golpes Potencializados','Ataques desarmados contam como mágicos e podem causar dano de força.']],
      7:[['Evasão','Dano nenhum em resistência de Destreza bem-sucedida (metade se falhar).']],8:[ASI],
      9:[['Movimento Acrobático','Corre por paredes e sobre líquidos sem cair.']],
      10:[['Foco Aprimorado','Rajada de Golpes faz três ataques desarmados; Defesa Paciente também concede PV temporários iguais a dois dados de Artes Marciais; Passo do Vento também move um aliado voluntário próximo junto com você.'],['Autorrestauração','Remove Enfeitiçado/Amedrontado/Envenenado e não sofre efeitos de comida/bebida.']],
      11:[['Característica de subclasse','A subclasse avança (11º nível).']],12:[ASI],
      13:[['Desviar Energia','Desviar Ataques funciona contra qualquer tipo de dano.']],
      14:[['Sobrevivente Disciplinado','Proficiência em todas as resistências; gasta Foco para refazer uma que falhou.']],
      15:[['Foco Perfeito','Ao rolar Iniciativa sem Foco, recupera 4 pontos.']],16:[ASI],
      17:[['Característica de subclasse','A subclasse avança (17º nível).']],
      18:[['Defesa Superior','Gasta Foco: resistência a todo dano exceto força por 1 minuto.']],19:[ASI],
      20:[['Corpo e Mente','Destreza e Sabedoria +4 (máx. 25).']]},
    'Paladino':{1:[['Imposição de Mãos','Ação bônus: toca uma criatura e gasta da reserva de cura (5 × nível de paladino, volta em descanso longo) para restaurar PV; gastar 5 PV da reserva também remove a condição Envenenado.'],['Conjuração','Magias de paladino com Carisma desde o 1º nível.'],['Maestria em Armas','Maestria de 2 armas.']],
      2:[['Estilo de Luta','Escolha um estilo de luta (talento).'],['Destruição do Paladino','Destruição Divina sempre preparada e conjurável 1×/descanso longo sem espaço.']],
      3:[['Canalizar Divindade','Sentido Divino e a opção do juramento; usos por descanso curto.'],SUB],4:[ASI],
      5:[['Ataque Extra','Dois ataques ao usar a ação Atacar.'],['Montaria Fiel','Encontrar Montaria sempre preparada, grátis 1×/descanso longo.']],
      6:[['Aura de Proteção','Você e aliados a 3 m somam seu Carisma nas resistências.']],
      7:[['Característica de subclasse','A subclasse avança (7º nível).']],8:[ASI],
      9:[['Repreender Ímpios','Canalizar Divindade, ação de Magia: celestiais, ínferos e mortos-vivos escolhidos a até 18 m fazem resistência de Sabedoria ou ficam Amedrontados por 1 minuto ou até sofrerem dano.']],
      10:[['Aura de Coragem','Você e aliados na aura não podem ficar Amedrontados.']],
      11:[['Golpes Radiantes','Ataques com arma causam +1d8 de dano radiante.']],12:[ASI],
      13:[['Magias de 4º nível','Espaço de 4º nível e 11 magias preparadas.']],
      14:[['Toque Restaurador','Imposição de Mãos também remove condições (Cego, Surdo, Paralisado etc.).']],
      15:[['Característica de subclasse','A subclasse avança (15º nível).']],16:[ASI],
      17:[['Magias de 5º nível','Espaço de 5º nível e 14 magias preparadas.']],
      18:[['Expansão da Aura','Suas auras alcançam 9 m.']],19:[ASI],
      20:[['Característica de subclasse','O juramento atinge o ápice (20º nível).']]},
    'Patrulheiro':{1:[['Conjuração','Magias de patrulheiro com Sabedoria desde o 1º nível.'],['Inimigo Favorito','Marca do Caçador sempre preparada, grátis um número de vezes igual à proficiência por descanso longo.'],['Maestria em Armas','Maestria de 2 armas.']],
      2:[['Explorador Hábil','Expertise em uma perícia e dois idiomas extras.'],['Estilo de Luta','Escolha um estilo de luta (talento) — ou Druidismo.']],
      3:[SUB],4:[ASI],5:[['Ataque Extra','Dois ataques ao usar a ação Atacar.']],
      6:[['Errante','Deslocamento +3 m e escalada/natação iguais ao deslocamento.']],
      7:[['Característica de subclasse','A subclasse avança (7º nível).']],8:[ASI],
      9:[['Especialização','Expertise em mais 2 perícias.']],
      10:[['Incansável','Ação bônus: ganha PV temporários iguais a 1d8 + Sabedoria, um número de vezes igual à proficiência por descanso longo. Ao fim de um descanso curto, seu nível de exaustão diminui em 1.']],
      11:[['Característica de subclasse','A subclasse avança (11º nível).']],12:[ASI],
      13:[['Caçador Implacável','Dano não quebra sua concentração em Marca do Caçador.']],
      14:[['Véu da Natureza','Ação bônus: fica Invisível até o fim do seu próximo turno (termina antes se atacar, causar dano ou conjurar uma magia). Usos iguais à proficiência por descanso longo.']],
      15:[['Característica de subclasse','A subclasse avança (15º nível).']],16:[ASI],
      17:[['Caçador Preciso','Vantagem em ataques contra a criatura marcada pela Marca do Caçador.']],
      18:[['Sentidos Selvagens','Visão às Cegas de 9 m.']],19:[ASI],
      20:[['Matador de Inimigos','Marca do Caçador causa 1d10 em vez de 1d6.']]},
  };
  const ASI_LEVELS = { 'Guerreiro':[4,6,8,12,14,16,19], 'Ladino':[4,8,10,12,16,19] };
  const asiLevels = cls => ASI_LEVELS[cls] || [4,8,12,16,19];

  // ---------- Catálogos de escolha ----------
  const FIGHTING_STYLES = [
    ['Arquearia','+2 nas jogadas de ataque com armas à distância.'],
    ['Combate Cego','Visão cega com alcance de 3 m: percebe o entorno mesmo sem enxergar, inclusive na escuridão total.'],
    ['Defesa','+1 na CA enquanto usa qualquer armadura, somando com escudo e demais bônus.'],
    ['Duelo','+2 no dano com arma corpo a corpo em uma mão e nenhuma outra arma.'],
    ['Combate com Armas Grandes','Com arma de duas mãos/versátil, trata 1s e 2s nos dados de dano como 3.'],
    ['Intercepção','Com escudo ou arma simples/marcial, reação para reduzir em 1d10 + proficiência o dano de um acerto contra criatura a até 1,5 m.'],
    ['Protetivo','Com escudo, reação impõe desvantagem num ataque contra aliado a até 1,5 m.'],
    ['Combate com Armas de Arremesso','Saque rápido de armas de arremesso e +2 no dano ao acertar um ataque à distância com uma delas.'],
    ['Combate com Duas Armas','Soma o modificador ao dano do ataque extra com a segunda arma.'],
    ['Combate Desarmado','Ataques desarmados causam 1d6 + Força (1d8 sem armas/escudo) e dano a agarrados.'],
  ];
  const INVOCATIONS = [
    ['Agonia Dilacerante','Some Carisma ao dano do Raio Místico.',1],['Explosão Repulsiva','Raio Místico empurra o alvo 3 m.',1],
    ['Visão do Diabo','Enxerga normalmente na escuridão, inclusive mágica, até 36 m.',1],['Máscara de Muitas Faces','Disfarçar-se à vontade, sem espaço.',1],
    ['Sussurros da Sepultura','Falar com os Mortos à vontade, sem espaço.',1],['Pacto da Lâmina','Cria/vincula uma arma de pacto que usa Carisma.',1],
    ['Pacto da Corrente','Familiar especial (diabrete, pseudodragão etc.).',1],['Pacto do Tomo','Grimório com 3 truques de qualquer lista e rituais.',1],
    ['Pacto do Talismã','Talismã que soma 1d4 a testes que falharam.',1],['Armadura das Sombras','Armadura Arcana à vontade, sem espaço.',1],
    ['Olhos do Guardião Rúnico','Lê qualquer idioma escrito.',1],['Salto Sobrenatural','Salto à vontade, sem espaço.',1],
    ['Visões Nebulosas','Imagem Silenciosa à vontade, sem espaço.',1],['Lâmina Sedenta','Ataque Extra com a arma de pacto (Pacto da Lâmina).',5],['Mente de Um','Falar com Animais à vontade, sem espaço.',5],
    ['Passo Ascendente','Levitação em si à vontade, sem espaço.',5],['Lança de Letargia','Raio Místico reduz o deslocamento do alvo em 3 m.',5],
    ['Dom da Mente Mística','Resistência a dano psíquico e refaz resistências mentais.',5],['Mortalha de Sombras','Invisibilidade à vontade na penumbra ou escuridão, sem espaço (requer 5º nível).',5],
    ['Mestre das Muitas Formas','Alterar-se à vontade, sem espaço (requer 15º nível).',15],['Dom dos Protetores','Aliados que descansam perto ganham PV temporários (Pacto do Tomo, requer 5º nível).',5],
    ['Lâmina Devoradora','Dano extra e PV temporários com a arma de pacto (Pacto da Lâmina).',12],['Correntes de Carceri','Segurar Monstro em celestiais/ínferos/elementais à vontade (Pacto da Corrente).',15],
    ['Visões de Reinos Distantes','Olho Arcano à vontade, sem espaço.',15],['Salto Sobrenatural Maior','Voo em si à vontade, sem espaço (requer Passo Ascendente e 15º nível).',15],
    ['Mente Sobrenatural','Vantagem em resistências para manter a concentração em magias.',1],
    ['Lança Sobrenatural','O alcance do Raio Místico dobra para 72 m (requer Raio Místico).',1],
    ['Vigor Ínfero','Vida Falsa em si à vontade, sem espaço.',1],
    ['Olhar de Dois Mundos','Ação: enxerga pelos sentidos de uma criatura voluntária tocada por até 1 hora.',1],
    ['Investimento do Mestre da Corrente','O familiar do Pacto da Corrente ganha voo/natação, ataques mágicos e usa sua CD (Pacto da Corrente, requer 5º nível).',5],
    ['Golpe Sobrenatural','Ao acertar com a arma de pacto, gasta um espaço de pacto para +1d8 de força por nível do espaço e derrubar alvo Enorme ou menor (Pacto da Lâmina, requer 5º nível).',5],
    ['Dom das Profundezas','Respira debaixo d’água, natação igual ao deslocamento e conjura Respirar na Água 1×/descanso longo sem espaço (requer 5º nível).',5],
    ['Hex Enlouquecedor','Ação bônus: criatura amaldiçoada por sua Danação e vizinhos sofrem dano psíquico igual ao Carisma (requer 5º nível).',5],
    ['Servo Morto-Vivo','Animar Mortos 1×/descanso longo sem espaço (requer 5º nível).',5],
    ['Palavra Pavorosa','Confusão 1×/descanso longo usando um espaço de pacto (requer 7º nível).',7],
    ['Escultor de Carne','Polimorfia 1×/descanso longo usando um espaço de pacto (requer 7º nível).',7],
    ['Fuga do Trapaceiro','Movimentação Livre em si 1×/descanso longo sem espaço (requer 7º nível).',7],
    ['Drenar Vida','Ao acertar com a arma de pacto, +Carisma de dano necrótico (Pacto da Lâmina, requer 9º nível).',9],
    ['Servos do Caos','Convocar Elemental 1×/descanso longo usando um espaço de pacto (requer 9º nível).',9],
    ['Visão de Bruxa','Visão verdadeira com alcance de 9 m (requer 15º nível).',15],
  ];
  const METAMAGIC = [
    ['Magia Cuidadosa','Custo: 1 ponto. Criaturas escolhidas (até o modificador de Carisma) passam automaticamente na resistência da magia e não sofrem dano se normalmente sofreriam metade.'],
    ['Magia Distante','Custo: 1 ponto. Dobra o alcance da magia; magia de toque passa a alcançar 9 m.'],
    ['Magia Potencializada','Custo: 1 ponto. Rerrola dados de dano da magia até o modificador de Carisma (usa os novos resultados). Pode ser combinada com outra metamagia.'],
    ['Magia Estendida','Custo: 1 ponto. Dobra a duração (máx. 24 h) e você tem vantagem em resistências para manter a concentração nela.'],
    ['Magia Elevada','Custo: 2 pontos. Um alvo da magia tem desvantagem na primeira resistência contra ela.'],
    ['Magia Acelerada','Custo: 2 pontos. Magia com tempo de conjuração de uma ação passa a ser conjurada como ação bônus (não pode conjurar outra magia com espaço no mesmo turno além de truque).'],
    ['Magia Buscadora','Custo: 1 ponto. Ao errar um ataque de magia, rerrola o d20 e usa o novo resultado. Pode ser combinada com outra metamagia.'],
    ['Magia Sutil','Custo: 1 ponto. Conjura sem componentes verbais, somáticos nem materiais (exceto material consumido com custo em PO).'],
    ['Magia Transmutada','Custo: 1 ponto. Troca o dano de ácido, frio, fogo, elétrico, veneno ou trovejante da magia por outro tipo dessa lista.'],
    ['Magia Gêmea','Custo: 1 ponto. Magia que mira uma criatura passa a mirar uma segunda criatura dentro do alcance (a magia não pode ter alcance de você).'],
  ];
  const MANEUVERS = [
    ['Ataque de Emboscada','+dado de superioridade em Furtividade ou Iniciativa.'],
    ['Ataque de Isca','Troca de lugar com aliado e dá PV temporários a ele.'],
    ['Ataque do Comandante','Aliado usa a reação para atacar com bônus de dano.'],
    ['Ataque Desarmante','Alvo derruba um item se falhar na resistência de Força.'],
    ['Ataque Distrativo','Próximo ataque de aliado contra o alvo tem vantagem.'],
    ['Ataque Amedrontador','Alvo fica Amedrontado até seu próximo turno.'],
    ['Ataque de Finta','Ação bônus: vantagem no próximo ataque e +dado de dano.'],
    ['Ataque de Flanqueio','Aliado próximo ataca o mesmo alvo com a reação.'],
    ['Ataque de Empurrão','Empurra o alvo 4,5 m se falhar na resistência de Força.'],
    ['Ataque de Derrubada','Alvo Grande ou menor cai se falhar na resistência de Força.'],
    ['Ataque de Varredura','Atinge uma segunda criatura próxima com o dado de superioridade.'],
    ['Ataque de Precisão','Some o dado de superioridade à jogada de ataque.'],
    ['Arremesso Rápido','Arremessa uma arma como ação bônus com +dado de dano.'],
    ['Manobra Evasiva','Move-se com +dado na CA contra ataques de oportunidade.'],
    ['Golpe Ameaçador','Vantagem em Intimidação/Atuação/Persuasão somando o dado.'],
    ['Ataque de Provocação','Alvo tem desvantagem para atacar outros que não você.'],
    ['Manobra de Reagrupamento','Aliado ganha PV temporários.'],
    ['Ataque de Resposta','Reação: ataca quem errou um ataque contra você.'],
    ['Aparar','Reação, ao sofrer dano corpo a corpo: reduz o dano em dado de superioridade + Destreza.'],
    ['Ataque de Prontidão','Reação, quando uma criatura entra no seu alcance: ataca com +dado de superioridade no dano.'],
    ['Ataque de Estocada','Alcance corpo a corpo +1,5 m neste ataque e +dado de superioridade no dano.'],
    ['Avaliação Tática','+dado de superioridade num teste de História, Intuição ou Investigação.'],
    ['Manobra de Arremesso','Arremessa uma arma com +dado de superioridade no dano (ver Arremesso Rápido para a versão em ação bônus).'],
  ];
  const ORDERS = {
    'Clérigo':[['Protetor','Proficiência com armaduras pesadas e armas marciais.'],
               ['Taumaturgo','Um truque de clérigo extra e soma Sabedoria em Arcanismo e Religião.']],
    'Druida':[['Mago','Um truque de druida extra e soma Sabedoria em Arcanismo e Natureza.'],
              ['Guardião','Proficiência com armaduras médias e armas marciais.']],
  };
  // Contagens acumuladas por nível
  const countAt = (table, level) => { let n = 0; for (const [l, c] of table) if (level >= l) n = c; return n; };
  const INVOC_COUNT = [[1,1],[2,3],[5,5],[7,6],[9,7],[12,8],[15,9],[18,10]];
  const META_COUNT = [[2,2],[10,4],[17,6]];
  const MANEUVER_COUNT = [[3,3],[7,5],[10,7],[15,9]];
  const MASTERY_COUNT = { 'Bárbaro':[[1,2],[4,3],[10,4]], 'Guerreiro':[[1,3],[4,4],[10,5],[16,6]],
    'Paladino':[[1,2]], 'Patrulheiro':[[1,2]], 'Ladino':[[1,2]] };
  const EXPERTISE_COUNT = { 'Ladino':[[1,2],[6,4]], 'Bardo':[[2,2],[9,4]], 'Patrulheiro':[[2,1],[9,3]], 'Mago':[[2,1]] };
  const maxSpellLevel = (cls, level) => {
    const c = RULES.CLASSES[cls]; if (!c || !c.cast) return 0;
    if (c.cast.type === 'full') return Math.min(9, Math.ceil(level / 2));
    if (c.cast.type === 'pact') return Math.min(5, Math.ceil(level / 2));
    return Math.min(5, Math.floor((level + 3) / 4)); // meio-conjurador
  };
  const spellOptions = (cls, level, cantrip) => RULES.SPELLS
    .filter(s => s.classes.includes(cls) && (cantrip ? s.level === 0 : s.level > 0 && s.level <= maxSpellLevel(cls, level)))
    .map(s => ({ name: s.name, level: s.level,
      label: typeof spellDisplayName === 'function' ? spellDisplayName(s.name) : s.name,
      desc: (s.level === 0 ? 'Truque' : 'Magia de ' + s.level + 'º nível')
        + (typeof spellDetailFor === 'function' && spellDetailFor(s.name) ? ' · ' + spellDetailFor(s.name) : '') }));

  // Escolhas que um nível específico abre (delta em relação ao nível anterior).
  // ctx: {subclass, knownSpells:[nomes], knownCantrips:[nomes], chosen:{chave:[nomes]}}
  function choicesForLevel(cls, level, ctx) {
    ctx = ctx || {}; const chosen = ctx.chosen || {};
    const out = [];
    const delta = table => countAt(table, level) - countAt(table, level - 1);
    if (level === 3) out.push({ key:'subclass', kind:'subclass', title:'Subclasse (3º nível)', count:1,
      options:(typeof SUBCLASS_INFO !== 'undefined' ? SUBCLASS_INFO.filter(([c]) => c === cls) : [])
        .map(([, pt, en, s]) => {
          const d = typeof SUBCLASS_DETAILS !== 'undefined' ? SUBCLASS_DETAILS[cls + '|' + pt] : null;
          const lvls = d ? Object.keys(d.features).sort((a, b) => a - b)
            .map(l => l + 'º: ' + d.features[l].map(([n]) => n).join(', ')).join(' · ') : '';
          return { name: pt, desc: (d ? d.overview : s) + ' (' + en + ')' + (lvls ? ' Habilidades — ' + lvls + '.' : '') };
        }) });
    if (asiLevels(cls).includes(level)) out.push({ key:'asi' + level, kind:'asi',
      title: level === 19 ? 'Dádiva Épica ou Talento (19º nível)' : 'Talento ou Aumento de Atributo (' + level + 'º nível)', count:1, epic: level === 19 });
    const styleAt = { 'Guerreiro':1, 'Paladino':2, 'Patrulheiro':2 }[cls];
    if (styleAt === level) out.push({ key:'style', kind:'choice', title:'Estilo de Luta', count:1,
      options: FIGHTING_STYLES.map(([name, desc]) => ({ name, desc })) });
    if (ORDERS[cls] && level === 1) out.push({ key:'order', kind:'choice',
      title: cls === 'Clérigo' ? 'Ordem Divina' : 'Ordem Primal', count:1,
      options: ORDERS[cls].map(([name, desc]) => ({ name, desc })) });
    if (cls === 'Bruxo' && delta(INVOC_COUNT) > 0) out.push({ key:'invocations', kind:'choice',
      title:'Invocações Místicas', count: delta(INVOC_COUNT),
      options: INVOCATIONS.filter(([n, , min]) => level >= min && !(chosen.invocations || []).includes(n))
        .map(([name, desc, min]) => ({ name, desc: desc + (min > 1 ? ' (requer ' + min + 'º nível)' : '') })) });
    if (cls === 'Feiticeiro' && delta(META_COUNT) > 0) out.push({ key:'metamagic', kind:'choice',
      title:'Metamagia', count: delta(META_COUNT),
      options: METAMAGIC.filter(([n]) => !(chosen.metamagic || []).includes(n)).map(([name, desc]) => ({ name, desc })) });
    if (cls === 'Guerreiro' && ctx.subclass === 'Mestre de Batalha' && delta(MANEUVER_COUNT) > 0)
      out.push({ key:'maneuvers', kind:'choice', title:'Manobras (dados de superioridade d8)', count: delta(MANEUVER_COUNT),
        options: MANEUVERS.filter(([n]) => !(chosen.maneuvers || []).includes(n)).map(([name, desc]) => ({ name, desc: 'Gasta 1 dado de superioridade. ' + desc + ' CD de resistência (quando houver): 8 + Força ou Destreza (a maior) + proficiência.' })) });
    if (MASTERY_COUNT[cls] && delta(MASTERY_COUNT[cls]) > 0) out.push({ key:'mastery', kind:'choice',
      title:'Maestria em Armas', count: delta(MASTERY_COUNT[cls]),
      options: Object.entries(RULES.WEAPONS).filter(([n, w]) => n !== 'Desarmado' && !(chosen.mastery || []).includes(n)
        && (cls !== 'Bárbaro' || w.kind === 'melee')
        && (cls !== 'Ladino' || w.props.includes('acuidade') || w.props.includes('leve') || ['Adaga','Azagaia','Bordão','Clava','Clava Grande','Foice','Lança','Maça','Machadinha','Martelo Leve','Arco Curto','Besta Leve','Funda','Dardo'].includes(n)))
        .map(([name, w]) => ({ name, desc: w.dmg + ' ' + w.type + ' · maestria ' + w.mastery })) });
    if (EXPERTISE_COUNT[cls] && delta(EXPERTISE_COUNT[cls]) > 0) out.push({ key:'expertise', kind:'expertise',
      title:'Especialização (expertise)', count: delta(EXPERTISE_COUNT[cls]) });
    // Escolhas nomeadas que antes só viviam no texto da característica.
    // O pop-up de escolhas (choices.js) mostra todas; aqui elas entram
    // também na criação guiada e na subida de nível.
    if (cls === 'Bárbaro' && level === 3) out.push({ key:'primalKnowledge', kind:'choice',
      title:'Conhecimento Primal — perícia', count:1,
      options:['Lidar com Animais','Atletismo','Intimidação','Natureza','Percepção','Sobrevivência']
        .map(name => ({ name, desc:'Proficiência nesta perícia; durante a Fúria, testes dela podem usar Força.' })) });
    if (cls === 'Clérigo' && level === 7) out.push({ key:'blessedStrikes', kind:'choice',
      title:'Golpes Abençoados', count:1, options:[
        { name:'Golpe Divino', desc:'Uma vez por turno, ao acertar com arma, causa dano radiante ou necrótico extra (cresce no 14º).' },
        { name:'Conjuração Potente', desc:'Some Sabedoria ao dano dos seus truques de clérigo.' }] });
    if (cls === 'Druida' && level === 7) out.push({ key:'elementalFury', kind:'choice',
      title:'Fúria Elemental', count:1, options:[
        { name:'Golpe Primal', desc:'Uma vez por turno, ao acertar com arma ou Forma Selvagem, causa dano de frio, fogo, elétrico ou trovejante extra (cresce no 15º).' },
        { name:'Conjuração Potente', desc:'Some Sabedoria ao dano dos seus truques de druida.' }] });
    if (cls === 'Druida' && [2,4,8].includes(level)) out.push({ key:'wildShapeForms', kind:'choice',
      title:'Formas de Forma Selvagem conhecidas', count: level === 2 ? 4 : 2, allowCustom:true,
      subtitle:'Formas de fera conhecidas até este nível; anote outras com o mestre.',
      options:['Lobo','Pantera','Urso-pardo','Cavalo','Aranha gigante','Sapo gigante','Águia','Crocodilo','Tigre','Elefante']
        .filter(name => !(chosen.wildShapeForms || []).includes(name))
        .map(name => ({ name, desc:'Forma conhecida de Forma Selvagem (confirme o ND permitido neste nível).' })) });
    if (cls === 'Artífice' && [2,6,10,14].includes(level)) out.push({ key:'infusionPlans', kind:'choice',
      title:'Planos de replicar item mágico', count: level === 2 ? 4 : 2, allowCustom:true,
      subtitle:'Planos conhecidos; quantos itens ficam ativos sobe com o nível.',
      options:['Armadura +1','Escudo +1','Arma +1','Varinha de segredos','Mochila de carga','Botas élficas','Manto de proteção','Anel de natação','Lanterna reveladora','Corda de escalada','Óculos noturnos','Amuleto da saúde']
        .filter(name => !(chosen.infusionPlans || []).includes(name))
        .map(name => ({ name, desc:'Plano de item mágico replicável (confirme disponibilidade neste nível).' })) });
    if (cls === 'Bruxo' && [11,13,15,17].includes(level)) {
      const circle = { 11:6, 13:7, 15:8, 17:9 }[level];
      out.push({ key:'mysticArcanum' + circle, kind:'choice',
        title:'Arcano Místico — magia de ' + circle + 'º nível', count:1,
        options: RULES.SPELLS.filter(s => s.classes.includes('Bruxo') && s.level === circle)
          .map(s => ({ name:s.name, desc:'Magia de ' + circle + 'º nível, 1×/descanso longo sem espaço de pacto.' })) });
    }
    if (cls === 'Mago' && level === 18) {
      [1,2].forEach(circle => out.push({ key:'spellMastery' + circle, kind:'choice',
        title:'Maestria de Magias — ' + circle + 'º nível', count:1,
        options: RULES.SPELLS.filter(s => s.classes.includes('Mago') && s.level === circle)
          .map(s => ({ name:s.name, desc:'Conjurável sem gastar espaço no nível base.' })) }));
    }
    if (cls === 'Mago' && level === 20) out.push({ key:'signatureSpells', kind:'choice',
      title:'Magias Assinatura — 3º nível', count:2,
      options: RULES.SPELLS.filter(s => s.classes.includes('Mago') && s.level === 3)
        .map(s => ({ name:s.name, desc:'Sempre preparada; 1×/descanso curto ou longo sem espaço.' })) });
    if (cls === 'Patrulheiro' && level === 2) out.push({ key:'deftExplorerLanguages', kind:'choice',
      title:'Explorador Hábil — idiomas', count:2, min:0, required:false, allowCustom:true,
      options:['Élfico','Anão','Halfling','Gnômico','Orc','Dracônico','Celestial','Infernal','Silvestre','Subterrâneo']
        .map(name => ({ name, desc:'Idioma extra.' })) });
    if (cls === 'Ladino' && level === 1) out.push({ key:'thievesCantLanguage', kind:'choice',
      title:'Gíria de Ladrão — idioma extra', count:1, min:0, required:false, allowCustom:true,
      options:['Élfico','Anão','Halfling','Gnômico','Orc','Dracônico','Celestial','Infernal','Silvestre','Subterrâneo']
        .map(name => ({ name, desc:'Idioma extra além da Gíria de Ladrão.' })) });
    // Magias: truques e preparadas/conhecidas que aumentam neste nível
    const c = RULES.CLASSES[cls];
    if (c && c.cast && level > 1) {
      const dCantrip = c.cantrips(level) - c.cantrips(level - 1);
      if (dCantrip > 0) out.push({ key:'cantrips', kind:'spells', cantrip:true, title:'Truque novo', count:dCantrip,
        options: spellOptions(cls, level, true).filter(o => !(ctx.knownCantrips || []).includes(o.name)) });
      const fake = { abilities:{ str:10,dex:10,con:10,int:16,wis:16,cha:16 } };
      let dPrep = c.prepared(level, fake) - c.prepared(level - 1, fake);
      if (cls === 'Mago') dPrep = Math.max(dPrep, 2); // grimório: +2 magias por nível
      const newCircle = maxSpellLevel(cls, level) > maxSpellLevel(cls, level - 1);
      if (newCircle) dPrep = Math.max(dPrep, 1);
      if (dPrep > 0) {
        const secrets = cls === 'Bardo' && [10,14,18].includes(level);
        const opts = secrets
          ? RULES.SPELLS.filter(s => s.level > 0 && s.level <= maxSpellLevel(cls, level))
              .map(s => ({ name:s.name, level:s.level,
                label: typeof spellDisplayName === 'function' ? spellDisplayName(s.name) : s.name,
                desc:'Segredos Mágicos: magia de ' + s.level + 'º nível de qualquer lista.' }))
          : spellOptions(cls, level, false);
        out.push({ key:'spells', kind:'spells',
          title: cls === 'Mago' ? 'Magias novas no grimório'
            : secrets ? 'Segredos Mágicos / magias novas'
            : 'Magias novas (preparadas/conhecidas)', count:dPrep,
          options: opts.filter(o => !(ctx.knownSpells || []).includes(o.name)) });
      }
    }
    return out;
  }
  // Todas as escolhas acumuladas até um nível (criação guiada em nível alto)
  function choicesUpTo(cls, level, ctx) {
    ctx = ctx || {};
    const merged = {};
    for (let l = 1; l <= level; l++) {
      for (const ch of choicesForLevel(cls, l, ctx)) {
        if (ch.kind === 'spells') continue; // magias têm passo próprio na criação
        if (!merged[ch.key]) merged[ch.key] = { ...ch, count: 0 };
        merged[ch.key].count += ch.count;
        merged[ch.key].options = ch.options; // opções do nível mais alto valem p/ o total
      }
    }
    return Object.values(merged);
  }
  const featuresForLevel = (cls, level) => (CLASS_FEATURES[cls] || {})[level] || [];
  const featuresUpTo = (cls, level) => {
    const out = [];
    for (let l = 1; l <= level; l++) featuresForLevel(cls, l).forEach(([name, desc]) => out.push({ level:l, name, desc }));
    return out;
  };
  // Aplica as escolhas de um nível na ficha (muta e devolve notas do que entrou)
  function applyPicks(c, level, picks) {
    picks = picks || {};
    const notes = [];
    c.choices = c.choices || {};
    c.features = c.features || '';
    const addFeature = line => { if (!c.features.includes(line)) c.features += (c.features ? '\n' : '') + line; };
    featuresForLevel(c.className, level).forEach(([name, desc]) => {
      if (name === 'Subclasse' || name.startsWith('Característica de subclasse') || name.startsWith('Aumento de Atributo')) return;
      addFeature('Nível ' + level + ' — ' + name + ': ' + desc);
    });
    const subName = (picks.subclass && picks.subclass[0]) || c.subclass;
    const subDet = subName && typeof SUBCLASS_DETAILS !== 'undefined'
      ? SUBCLASS_DETAILS[c.className + '|' + subName] : null;
    if (subDet && subDet.features[level]) {
      subDet.features[level].forEach(([name, desc]) =>
        addFeature('Nível ' + level + ' — ' + subName + ': ' + name + ': ' + desc));
    }
    if (picks.subclass && picks.subclass[0]) {
      c.subclass = picks.subclass[0];
      const info = (typeof SUBCLASS_INFO !== 'undefined' ? SUBCLASS_INFO : []).find(([cl, pt]) => cl === c.className && pt === c.subclass);
      addFeature('Nível 3 — Subclasse ' + c.subclass + (info ? ': ' + info[3] : ''));
      notes.push('subclasse ' + c.subclass);
    }
    for (const [key, val] of Object.entries(picks)) {
      if (key === 'subclass' || !val) continue;
      if (key.startsWith('asi')) {
        if (val.type === 'feat' && val.feat) {
          c.feats = c.feats || [];
          if (!c.feats.includes(val.feat)) c.feats.push(val.feat);
          addFeature('Nível ' + level + ' — Talento: ' + val.feat);
          notes.push('talento ' + val.feat);
        } else if (val.type === 'ability') {
          const gains = val.mode === '2' ? [[val.plus2, 2]] : [[val.plus1a, 1], [val.plus1b, 1]];
          gains.forEach(([ab, n]) => { if (ab) c.abilities[ab] = Math.min(20, (c.abilities[ab] || 10) + n); });
          const txt = gains.filter(([ab]) => ab).map(([ab, n]) => '+' + n + ' ' + RULES.AB_PT[ab]).join(', ');
          addFeature('Nível ' + level + ' — Aumento de Atributo: ' + txt);
          notes.push(txt);
        }
        continue;
      }
      const names = Array.isArray(val) ? val : [val];
      if (key === 'expertise') {
        c.skills = c.skills || {};
        names.forEach(n => { c.skills[n] = 2; });
        if (names.length) { addFeature('Nível ' + level + ' — Especialização: ' + names.join(', ')); notes.push('expertise ' + names.join(', ')); }
        continue;
      }
      if (key === 'spells' || key === 'cantrips' || key.startsWith('mysticArcanum')
          || key.startsWith('spellMastery') || key === 'signatureSpells') {
        c.spells = c.spells || [];
        names.forEach(n => {
          if (c.spells.some(s => s.name === n)) return;
          const s = RULES.SPELLS.find(x => x.name === n);
          c.spells.push({ id:'s' + Math.random().toString(36).slice(2, 8), name:n, level: s ? s.level : (key === 'cantrips' ? 0 : 1), prepared:true });
        });
        if (key !== 'spells' && key !== 'cantrips') {
          c.choices[key] = [...new Set([...(c.choices[key] || []), ...names])];
          const special = key.startsWith('mysticArcanum') ? 'Arcano Místico'
            : key.startsWith('spellMastery') ? 'Maestria de Magias' : 'Magias Assinatura';
          if (names.length) {
            addFeature('Nível ' + level + ' — ' + special + ': ' + names.join(', '));
            notes.push(special + ': ' + names.join(', '));
          }
        } else if (names.length) {
          notes.push((key === 'cantrips' ? 'truque ' : 'magias ') + names.join(', '));
        }
        continue;
      }
      if (key === 'primalKnowledge') {
        c.skills = c.skills || {};
        names.forEach(n => { c.skills[n] = Math.max(1, c.skills[n] || 0); });
      }
      // escolhas genéricas: estilo, ordem, invocações, metamagia, manobras, maestria
      c.choices[key] = [...new Set([...(c.choices[key] || []), ...names])];
      const label = { style:'Estilo de Luta', order: c.className === 'Clérigo' ? 'Ordem Divina' : 'Ordem Primal',
        invocations:'Invocações Místicas', metamagic:'Metamagia', maneuvers:'Manobras', mastery:'Maestria em Armas',
        primalKnowledge:'Conhecimento Primal', blessedStrikes:'Golpes Abençoados',
        elementalFury:'Fúria Elemental', wildShapeForms:'Formas de Forma Selvagem',
        infusionPlans:'Planos de item mágico', deftExplorerLanguages:'Idiomas do Explorador Hábil',
        thievesCantLanguage:'Idioma extra' }[key] || key;
      if (names.length) { addFeature('Nível ' + level + ' — ' + label + ': ' + names.join(', ')); notes.push(label + ': ' + names.join(', ')); }
      if (key === 'style') { c.feats = c.feats || []; names.forEach(n => { if (!c.feats.includes(n)) c.feats.push(n); }); }
    }
    return notes;
  }
  return { SPECIES_DETAIL, CLASS_FEATURES, FIGHTING_STYLES, INVOCATIONS, METAMAGIC, MANEUVERS,
    asiLevels, maxSpellLevel, choicesForLevel, choicesUpTo, featuresForLevel, featuresUpTo, applyPicks };
})();
