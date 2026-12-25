// CODEX — motor de regras D&D 2024 (resumos próprios; sem texto protegido).
// Usado pela criação guiada e pela automação da ficha.
const RULES = (() => {
  const AB = ['str','dex','con','int','wis','cha'];
  const AB_PT = {str:'Força',dex:'Destreza',con:'Constituição',int:'Inteligência',wis:'Sabedoria',cha:'Carisma'};
  const mod = s => Math.floor(((+s||10)-10)/2);
  const profForLevel = l => 2 + Math.floor(((+l||1)-1)/4);

  // saves, perícias (escolha), conjuração, recursos por nível (resumo)
  // Preparadas/truques: coluna fixa da tabela da classe (2024), sem somar o modificador.
  const CLASSES = {
    'Artífice':{die:8,saves:['con','int'],skills:2,skillList:['Arcanismo','História','Investigação','Medicina','Natureza','Percepção','Prestidigitação'],armor:'leve, média e escudos',weapons:'simples',cast:{ab:'int',type:'half'},cantrips:l=>l>=14?4:l>=10?3:2,prepared:l=>[2,3,4,5,6,6,7,7,9,9,10,10,11,11,12,12,14,14,15,15][l-1],features:['Conjuração','Magia de Funileiro'],resources:l=>[{key:'infusoes',name:'Infusões ativas',max:l>=18?6:l>=14?5:l>=10?4:l>=6?3:2,reset:'long'}],equip:[['Armadura de Couro Batido','2 adagas','Ferramentas de ladrão','Mochila de explorador'],['50 PO']]},
    'Bárbaro':{die:12,saves:['str','con'],skills:2,skillList:['Lidar com Animais','Atletismo','Intimidação','Natureza','Percepção','Sobrevivência'],armor:'leve, média e escudos',weapons:'simples e marciais',features:['Fúria','Defesa sem Armadura','Maestria em Armas'],resources:l=>[{key:'furia',name:'Fúria',max:l>=17?6:l>=12?5:l>=6?4:l>=3?3:2,reset:'long'}],equip:[['Machado Grande','4 machadinhas','Mochila de explorador'],['75 PO']]},
    'Bardo':{die:8,saves:['dex','cha'],skills:3,skillList:null,armor:'leve',weapons:'simples',cast:{ab:'cha',type:'full'},cantrips:l=>l>=10?4:l>=4?3:2,prepared:l=>[4,5,6,7,9,10,11,12,14,15,16,16,17,17,18,18,19,20,21,22][l-1],features:['Inspiração de Bardo','Conjuração'],resources:(l,c)=>[{key:'inspiracao',name:'Inspiração de Bardo',max:Math.max(1,mod(c.abilities.cha)),reset:l>=5?'short':'long'}],equip:[['Armadura de Couro','2 adagas','Instrumento musical','Mochila de artista'],['90 PO']]},
    'Bruxo':{die:8,saves:['wis','cha'],skills:2,skillList:['Arcanismo','Enganação','História','Intimidação','Investigação','Natureza','Religião'],armor:'leve',weapons:'simples',cast:{ab:'cha',type:'pact'},cantrips:l=>l>=10?4:l>=4?3:2,prepared:l=>[2,3,4,5,6,7,8,9,10,10,11,11,12,12,13,13,14,14,15,15][l-1],features:['Magia de Pacto','Invocações Místicas'],resources:l=>[{key:'astucia',name:'Astúcia Mística',max:1,reset:'long'}],equip:[['Armadura de Couro','Foice','Foco arcano','Mochila de erudito'],['100 PO']]},
    'Clérigo':{die:8,saves:['wis','cha'],skills:2,skillList:['História','Intuição','Medicina','Persuasão','Religião'],armor:'leve, média e escudos',weapons:'simples',cast:{ab:'wis',type:'full'},cantrips:l=>l>=10?5:l>=4?4:3,prepared:l=>[4,5,6,7,9,10,11,12,14,15,16,16,17,17,18,18,19,20,21,22][l-1],features:['Conjuração','Ordem Divina'],resources:l=>l>=2?[{key:'canalizar',name:'Canalizar Divindade',max:l>=18?4:l>=6?3:2,reset:'short'}]:[],equip:[['Cota de Malha','Escudo','Maça','Símbolo sagrado','Mochila de sacerdote'],['110 PO']]},
    'Druida':{die:8,saves:['int','wis'],skills:2,skillList:['Arcanismo','Lidar com Animais','Intuição','Medicina','Natureza','Percepção','Religião','Sobrevivência'],armor:'leve e escudos',weapons:'simples',cast:{ab:'wis',type:'full'},cantrips:l=>l>=10?4:l>=4?3:2,prepared:l=>[4,5,6,7,9,10,11,12,14,15,16,16,17,17,18,18,19,20,21,22][l-1],features:['Conjuração','Idioma Druídico','Ordem Primal'],resources:l=>l>=2?[{key:'forma',name:'Forma Selvagem',max:l>=17?4:l>=6?3:2,reset:'short'}]:[],equip:[['Armadura de Couro','Escudo','Foice','Foco druídico','Mochila de explorador'],['50 PO']]},
    'Feiticeiro':{die:6,saves:['con','cha'],skills:2,skillList:['Arcanismo','Enganação','Intuição','Intimidação','Persuasão','Religião'],armor:'nenhuma',weapons:'simples',cast:{ab:'cha',type:'full'},cantrips:l=>l>=10?6:l>=4?5:4,prepared:l=>[2,4,6,7,9,10,11,12,14,15,16,16,17,17,18,18,19,20,21,22][l-1],features:['Conjuração','Metamagia'],resources:l=>l>=2?[{key:'pontos',name:'Pontos de Feitiçaria',max:l,reset:'long'}]:[],equip:[['Lança','2 adagas','Foco arcano','Mochila de explorador'],['50 PO']]},
    'Guerreiro':{die:10,saves:['str','con'],skills:2,skillList:['Acrobacia','Lidar com Animais','Atletismo','História','Intuição','Intimidação','Percepção','Sobrevivência'],armor:'todas e escudos',weapons:'simples e marciais',features:['Estilo de Luta','Retomar o Fôlego','Maestria em Armas'],resources:l=>[{key:'folego',name:'Retomar o Fôlego',max:l>=10?4:l>=4?3:2,reset:'short'}],equip:[['Cota de Malha','Espada Longa','Escudo','8 azagaias','Mochila de explorador'],['155 PO']]},
    'Ladino':{die:8,saves:['dex','int'],skills:4,skillList:['Acrobacia','Atletismo','Enganação','Intuição','Intimidação','Investigação','Percepção','Atuação','Persuasão','Prestidigitação','Furtividade'],armor:'leve',weapons:'simples e marciais de acuidade/leve',features:['Especialização','Ataque Furtivo','Gíria de Ladrão','Maestria em Armas'],resources:()=>[],equip:[['Armadura de Couro','2 adagas','Espada Curta','Arco Curto','Ferramentas de ladrão','Mochila de assaltante'],['100 PO']]},
    'Mago':{die:6,saves:['int','wis'],skills:2,skillList:['Arcanismo','História','Intuição','Investigação','Medicina','Natureza','Religião'],armor:'nenhuma',weapons:'simples',cast:{ab:'int',type:'full'},cantrips:l=>l>=10?5:l>=4?4:3,prepared:l=>[4,5,6,7,9,10,11,12,14,15,16,16,17,18,19,21,22,23,24,25][l-1],features:['Conjuração','Recuperação Arcana','Adepto Ritual'],resources:l=>[{key:'recuperacao',name:'Recuperação Arcana',max:1,reset:'long'}],equip:[['2 adagas','Foco arcano','Grimório','Mochila de erudito'],['55 PO']]},
    'Monge':{die:8,saves:['str','dex'],skills:2,skillList:['Acrobacia','Atletismo','História','Intuição','Religião','Furtividade'],armor:'nenhuma',weapons:'simples e marciais leves',features:['Artes Marciais','Defesa sem Armadura'],resources:l=>l>=2?[{key:'foco',name:'Pontos de Foco',max:l,reset:'short'}]:[],equip:[['Lança','5 adagas','Ferramentas de artesão','Mochila de explorador'],['50 PO']]},
    'Paladino':{die:10,saves:['wis','cha'],skills:2,skillList:['Atletismo','Intuição','Intimidação','Medicina','Persuasão','Religião'],armor:'todas e escudos',weapons:'simples e marciais',cast:{ab:'cha',type:'half'},cantrips:()=>0,prepared:l=>[2,3,4,5,6,6,7,7,9,9,10,10,11,11,12,12,14,14,15,15][l-1],features:['Imposição de Mãos','Conjuração','Maestria em Armas'],resources:(l,c)=>[{key:'maos',name:'Imposição de Mãos (PV)',max:5*l,reset:'long'},{key:'canalizar',name:'Canalizar Divindade',max:l>=11?3:l>=3?2:0,reset:'short'}].filter(r=>r.max>0),equip:[['Cota de Malha','Escudo','Espada Longa','6 azagaias','Símbolo sagrado','Mochila de sacerdote'],['150 PO']]},
    'Patrulheiro':{die:10,saves:['str','dex'],skills:3,skillList:['Lidar com Animais','Atletismo','Intuição','Investigação','Natureza','Percepção','Furtividade','Sobrevivência'],armor:'leve, média e escudos',weapons:'simples e marciais',cast:{ab:'wis',type:'half'},cantrips:()=>0,prepared:l=>[2,3,4,5,6,6,7,7,9,9,10,10,11,11,12,12,14,14,15,15][l-1],features:['Conjuração','Inimigo Favorito','Maestria em Armas'],resources:l=>[{key:'inimigo',name:'Marca do Caçador grátis',max:profForLevel(l),reset:'long'}],equip:[['Armadura de Couro Batido','Cimitarra','Espada Curta','Arco Longo','Mochila de explorador'],['150 PO']]},
  };
  // Espécies: deslocamento, traços (resumo), linhagens quando há
  const SPECIES = {
    'Humano':{speed:'9 m',traits:['Versátil','Inspiração Heroica','Habilidoso (1 perícia)'],lineages:[],extraSkill:1,extraFeat:true},
    'Elfo':{speed:'9 m',traits:['Visão no Escuro 18 m','Sentidos Aguçados','Ancestral Feérico','Transe'],lineages:['Drow','Alto Elfo','Elfo da Floresta']},
    'Anão':{speed:'9 m',traits:['Visão no Escuro 36 m','Resistência Anã (veneno)','Tenacidade Anã (+1 PV/nível)','Faro para Pedra'],lineages:[],hpPerLevel:1},
    'Halfling':{speed:'9 m',traits:['Sortudo','Bravo','Agilidade Halfling','Furtivo por Natureza'],lineages:[]},
    'Gnomo':{speed:'9 m',traits:['Visão no Escuro 18 m','Astúcia Gnômica'],lineages:['Gnomo da Floresta','Gnomo das Rochas']},
    'Meio-Orc':{speed:'9 m',traits:['Visão no Escuro 36 m','Resistência Implacável','Disparada Adrenal'],lineages:[]},
    'Tiefling':{speed:'9 m',traits:['Visão no Escuro 18 m','Presença Sobrenatural','Legado Ínfero'],lineages:['Abissal','Ctônico','Infernal']},
    'Draconato':{speed:'9 m',traits:['Ancestral Dracônico','Sopro','Resistência a Dano','Voo Dracônico (5º)'],lineages:['Preto (ácido)','Azul (relâmpago)','Latão (fogo)','Bronze (relâmpago)','Cobre (ácido)','Dourado (fogo)','Verde (veneno)','Vermelho (fogo)','Prata (frio)','Branco (frio)']},
    'Aasimar':{speed:'9 m',traits:['Visão no Escuro 18 m','Resistência Celestial','Mãos Curativas','Portador da Luz','Revelação Celestial (3º)'],lineages:[]},
    'Golias':{speed:'10,5 m',traits:['Dom do Ancestral Gigante','Forma Grande (5º)','Porte Poderoso'],lineages:['Colina','Fogo','Gelo','Nuvem','Pedra','Tempestade']},
  };
  // Antecedentes 2024: atributos (+2/+1 ou +1/+1/+1 entre os três), talento de origem, perícias, ferramenta, equipamento ou 50 PO
  const BACKGROUNDS = {
    'Acólito':{abs:['int','wis','cha'],feat:'Iniciado em Magia',skills:['Intuição','Religião'],tool:'Suprimentos de calígrafo',equip:['Suprimentos de calígrafo','Livro de preces','Símbolo sagrado','Pergaminho','Vestes','8 PO']},
    'Artesão':{abs:['str','dex','int'],feat:'Artesão',skills:['Investigação','Persuasão'],tool:'Ferramentas de artesão',equip:['Ferramentas de artesão','2 bolsas','Roupas de viajante','32 PO']},
    'Artista':{abs:['str','dex','cha'],feat:'Músico',skills:['Acrobacia','Atuação'],tool:'Instrumento musical',equip:['Instrumento musical','2 fantasias','Espelho','Perfume','Roupas de viajante','11 PO']},
    'Camponês':{abs:['str','con','wis'],feat:'Duro na Queda',skills:['Lidar com Animais','Natureza'],tool:'Ferramentas de carpinteiro',equip:['Foice','Ferramentas de carpinteiro','Panela de ferro','Pá','Roupas de viajante','30 PO']},
    'Charlatão':{abs:['dex','con','cha'],feat:'Habilidoso',skills:['Enganação','Prestidigitação'],tool:'Kit de falsificação',equip:['Kit de falsificação','Fantasia','Roupas finas','15 PO']},
    'Criminoso':{abs:['dex','con','int'],feat:'Alerta',skills:['Prestidigitação','Furtividade'],tool:'Ferramentas de ladrão',equip:['2 adagas','Ferramentas de ladrão','Pé de cabra','2 bolsas','Roupas de viajante','16 PO']},
    'Eremita':{abs:['con','wis','cha'],feat:'Curandeiro',skills:['Medicina','Religião'],tool:'Kit de herbalismo',equip:['Bordão','Kit de herbalismo','Luminária','Livro de filosofia','Roupas de viajante','16 PO']},
    'Escriba':{abs:['dex','int','wis'],feat:'Habilidoso',skills:['Investigação','Percepção'],tool:'Suprimentos de calígrafo',equip:['Suprimentos de calígrafo','Luminária','Pergaminho','Roupas finas','23 PO']},
    'Guarda':{abs:['str','int','wis'],feat:'Alerta',skills:['Atletismo','Percepção'],tool:'Jogo de tabuleiro',equip:['Lança','Besta leve','20 virotes','Jogo de tabuleiro','Aljava','Algemas','Roupas de viajante','12 PO']},
    'Guia':{abs:['dex','con','wis'],feat:'Iniciado em Magia',skills:['Furtividade','Sobrevivência'],tool:'Ferramentas de cartógrafo',equip:['Arco Curto','20 flechas','Ferramentas de cartógrafo','Tenda','Roupas de viajante','3 PO']},
    'Marinheiro':{abs:['str','dex','wis'],feat:'Brigão de Taverna',skills:['Acrobacia','Percepção'],tool:'Ferramentas de navegador',equip:['Adaga','Ferramentas de navegador','Corda','Roupas de viajante','20 PO']},
    'Mercador':{abs:['con','int','cha'],feat:'Sortudo',skills:['Lidar com Animais','Persuasão'],tool:'Ferramentas de navegador',equip:['Ferramentas de navegador','2 bolsas','Roupas de viajante','22 PO']},
    'Nobre':{abs:['str','int','cha'],feat:'Habilidoso',skills:['História','Persuasão'],tool:'Jogo de tabuleiro',equip:['Jogo de tabuleiro','Roupas finas','Perfume','29 PO']},
    'Sábio':{abs:['con','int','wis'],feat:'Iniciado em Magia',skills:['Arcanismo','História'],tool:'Suprimentos de calígrafo',equip:['Bordão','Suprimentos de calígrafo','Livro de história','Pergaminho','Vestes','8 PO']},
    'Soldado':{abs:['str','dex','con'],feat:'Atacante Selvagem',skills:['Atletismo','Intimidação'],tool:'Jogo de tabuleiro',equip:['Lança','Arco Curto','20 flechas','Jogo de tabuleiro','Kit de curandeiro','Aljava','Roupas de viajante','14 PO']},
    'Viajante':{abs:['dex','wis','cha'],feat:'Sortudo',skills:['Intuição','Furtividade'],tool:'Ferramentas de ladrão',equip:['2 adagas','Ferramentas de ladrão','Jogo de tabuleiro','Saco de dormir','2 bolsas','Roupas de viajante','16 PO']},
  };
  // Armas: dano, tipo, propriedades, maestria (2024)
  const WEAPONS = {
    'Adaga':{dmg:'1d4',type:'perfurante',props:['acuidade','leve','arremesso 6/18'],mastery:'Ágil',kind:'melee'},
    'Azagaia':{dmg:'1d6',type:'perfurante',props:['arremesso 9/36'],mastery:'Lento',kind:'melee'},
    'Bordão':{dmg:'1d6',type:'concussão',props:['versátil 1d8'],mastery:'Derrubar',kind:'melee'},
    'Clava':{dmg:'1d4',type:'concussão',props:['leve'],mastery:'Lento',kind:'melee'},
    'Foice':{dmg:'1d4',type:'cortante',props:['leve'],mastery:'Ágil',kind:'melee'},
    'Lança':{dmg:'1d6',type:'perfurante',props:['arremesso 6/18','versátil 1d8'],mastery:'Aborrecer',kind:'melee'},
    'Maça':{dmg:'1d6',type:'concussão',props:[],mastery:'Aborrecer',kind:'melee'},
    'Machadinha':{dmg:'1d6',type:'cortante',props:['leve','arremesso 6/18'],mastery:'Atormentar',kind:'melee'},
    'Arco Curto':{dmg:'1d6',type:'perfurante',props:['munição 24/96','duas mãos'],mastery:'Atormentar',kind:'ranged'},
    'Besta Leve':{dmg:'1d8',type:'perfurante',props:['munição 24/96','recarga','duas mãos'],mastery:'Lento',kind:'ranged'},
    'Funda':{dmg:'1d4',type:'concussão',props:['munição 9/36'],mastery:'Lento',kind:'ranged'},
    'Cimitarra':{dmg:'1d6',type:'cortante',props:['acuidade','leve'],mastery:'Ágil',kind:'melee'},
    'Espada Curta':{dmg:'1d6',type:'perfurante',props:['acuidade','leve'],mastery:'Atormentar',kind:'melee'},
    'Espada Longa':{dmg:'1d8',type:'cortante',props:['versátil 1d10'],mastery:'Aborrecer',kind:'melee'},
    'Machado de Batalha':{dmg:'1d8',type:'cortante',props:['versátil 1d10'],mastery:'Derrubar',kind:'melee'},
    'Martelo de Guerra':{dmg:'1d8',type:'concussão',props:['versátil 1d10'],mastery:'Empurrar',kind:'melee'},
    'Rapieira':{dmg:'1d8',type:'perfurante',props:['acuidade'],mastery:'Atormentar',kind:'melee'},
    'Espada Grande':{dmg:'2d6',type:'cortante',props:['pesada','duas mãos'],mastery:'Rasgar',kind:'melee'},
    'Machado Grande':{dmg:'1d12',type:'cortante',props:['pesada','duas mãos'],mastery:'Fender',kind:'melee'},
    'Alabarda':{dmg:'1d10',type:'cortante',props:['pesada','alcance','duas mãos'],mastery:'Fender',kind:'melee'},
    'Arco Longo':{dmg:'1d8',type:'perfurante',props:['munição 45/180','pesada','duas mãos'],mastery:'Lento',kind:'ranged'},
    'Besta Pesada':{dmg:'1d10',type:'perfurante',props:['munição 30/120','pesada','recarga','duas mãos'],mastery:'Empurrar',kind:'ranged'},
    'Clava Grande':{dmg:'1d8',type:'concussão',props:['duas mãos'],mastery:'Empurrar',kind:'melee'},
    'Martelo Leve':{dmg:'1d4',type:'concussão',props:['leve','arremesso 6/18'],mastery:'Ágil',kind:'melee'},
    'Dardo':{dmg:'1d4',type:'perfurante',props:['acuidade','arremesso 6/18'],mastery:'Atormentar',kind:'ranged'},
    'Besta de Mão':{dmg:'1d6',type:'perfurante',props:['munição 9/36','leve','recarga'],mastery:'Atormentar',kind:'ranged'},
    'Chicote':{dmg:'1d4',type:'cortante',props:['acuidade','alcance'],mastery:'Lento',kind:'melee'},
    'Glaive':{dmg:'1d10',type:'cortante',props:['pesada','alcance','duas mãos'],mastery:'Rasgar',kind:'melee'},
    'Lança de Cavalaria':{dmg:'1d10',type:'perfurante',props:['alcance','duas mãos (uma se montado)'],mastery:'Derrubar',kind:'melee'},
    'Malho':{dmg:'2d6',type:'concussão',props:['pesada','duas mãos'],mastery:'Derrubar',kind:'melee'},
    'Mangual':{dmg:'1d8',type:'concussão',props:[],mastery:'Aborrecer',kind:'melee'},
    'Estrela da Manhã':{dmg:'1d8',type:'perfurante',props:[],mastery:'Aborrecer',kind:'melee'},
    'Pique':{dmg:'1d10',type:'perfurante',props:['pesada','alcance','duas mãos'],mastery:'Empurrar',kind:'melee'},
    'Tridente':{dmg:'1d8',type:'perfurante',props:['arremesso 6/18','versátil 1d10'],mastery:'Derrubar',kind:'melee'},
    'Picareta de Guerra':{dmg:'1d8',type:'perfurante',props:['versátil 1d10'],mastery:'Aborrecer',kind:'melee'},
    'Zarabatana':{dmg:'1',type:'perfurante',props:['munição 7,5/30','recarga'],mastery:'Atormentar',kind:'ranged',flat:true},
    'Desarmado':{dmg:'1',type:'concussão',props:[],mastery:'—',kind:'melee',flat:true},
  };
  const ARMORS = {
    'Nenhuma':{base:10,dexCap:null,kind:'nenhuma'},
    'Acolchoada':{base:11,dexCap:null,kind:'leve',stealthDis:true},
    'Couro':{base:11,dexCap:null,kind:'leve'},
    'Couro Batido':{base:12,dexCap:null,kind:'leve'},
    'Pele':{base:12,dexCap:2,kind:'média'},
    'Camisão de Malha':{base:13,dexCap:2,kind:'média'},
    'Cota de Escamas':{base:14,dexCap:2,kind:'média',stealthDis:true},
    'Peitoral':{base:14,dexCap:2,kind:'média'},
    'Meia Placa':{base:15,dexCap:2,kind:'média',stealthDis:true},
    'Cota de Anéis':{base:14,dexCap:0,kind:'pesada',stealthDis:true},
    'Cota de Malha':{base:16,dexCap:0,kind:'pesada',stealthDis:true,strReq:13},
    'Talas':{base:17,dexCap:0,kind:'pesada',stealthDis:true,strReq:15},
    'Placas':{base:18,dexCap:0,kind:'pesada',stealthDis:true,strReq:15},
  };
  const CONDITIONS = {
    'Agarrado':'Deslocamento 0 e não pode se beneficiar de bônus de deslocamento; desvantagem em ataques contra quem não te agarra; quem te agarra pode te arrastar gastando o dobro de movimento.',
    'Amedrontado':'Desvantagem em testes de atributo e ataques enquanto a fonte do medo estiver à vista; não pode se mover voluntariamente para mais perto dela.',
    'Atordoado':'Incapacitado, não pode se mover e fala com dificuldade; falha automática em resistências de Força e Destreza; ataques contra você têm vantagem.',
    'Caído':'Desvantagem nos seus ataques; ataques corpo a corpo contra você têm vantagem e à distância têm desvantagem; levantar custa metade do deslocamento; rastejar custa o dobro.',
    'Cego':'Falha automática em testes que exigem visão; seus ataques têm desvantagem e ataques contra você têm vantagem.',
    'Contido':'Deslocamento 0; seus ataques e resistências de Destreza têm desvantagem; ataques contra você têm vantagem.',
    'Enfeitiçado':'Não pode atacar quem te enfeitiçou nem mirar nele com efeitos prejudiciais; essa criatura tem vantagem em testes sociais com você.',
    'Envenenado':'Desvantagem em jogadas de ataque e testes de atributo.',
    'Exausto':'−2 por nível de exaustão em todos os testes de d20 e −1,5 m de deslocamento por nível; descanso longo remove 1 nível; 6 níveis = morte.',
    'Incapacitado':'Não pode realizar ações, ações bônus nem reações; a concentração em magias termina; não pode falar.',
    'Inconsciente':'Incapacitado e Caído, larga o que segura e não percebe o entorno; falha automática em Força/Destreza; ataques contra você têm vantagem e acerto corpo a corpo a até 1,5 m é crítico.',
    'Invisível':'Não pode ser visto sem magia ou sentido especial; vantagem na Iniciativa; seus ataques têm vantagem e ataques contra você têm desvantagem (se quem ataca não puder te ver).',
    'Paralisado':'Incapacitado, não pode se mover nem falar; falha automática em Força/Destreza; ataques contra você têm vantagem e acerto corpo a corpo a até 1,5 m é crítico.',
    'Petrificado':'Transformado em substância sólida: Incapacitado, não percebe o entorno, peso ×10; falha automática em Força/Destreza; resistência a todo dano; imune a veneno e à condição Envenenado.',
    'Surdo':'Falha automática em testes que exigem audição.',
  };
  // Catálogo de magias p/ escolha (nome, nível, classes) — resumo, sem texto
  const SPELLS = [
    ['Luz',0,'Artífice,Bardo,Clérigo,Feiticeiro,Mago'],['Mão Mágica',0,'Artífice,Bardo,Bruxo,Feiticeiro,Mago'],['Prestidigitação',0,'Artífice,Bardo,Bruxo,Feiticeiro,Mago'],['Orientação',0,'Artífice,Clérigo,Druida'],['Chama Sagrada',0,'Clérigo'],['Golpe Certeiro',0,'Bardo,Bruxo,Feiticeiro,Mago'],['Proteção contra Lâminas',0,'Bardo,Bruxo,Feiticeiro,Mago'],['Raio Místico',0,'Bruxo'],['Raio de Fogo',0,'Artífice,Feiticeiro,Mago'],['Estilhaço Mental',0,'Bruxo,Feiticeiro,Mago'],['Zombaria Viciosa',0,'Bardo'],['Estabilizar',0,'Clérigo,Druida'],['Resistência',0,'Clérigo,Druida'],['Taumaturgia',0,'Clérigo'],['Druidismo',0,'Druida'],['Produzir Chama',0,'Druida'],['Arte Druídica',0,'Druida'],['Ilusão Menor',0,'Bardo,Bruxo,Feiticeiro,Mago'],['Mensagem',0,'Bardo,Feiticeiro,Mago'],['Toque Gélido',0,'Bruxo,Feiticeiro,Mago'],['Rajada de Veneno',0,'Bruxo,Druida,Feiticeiro,Mago'],['Explosão Ácida',0,'Feiticeiro,Mago'],['Luzes Dançantes',0,'Bardo,Feiticeiro,Mago'],['Consertar',0,'Artífice,Bardo,Clérigo,Druida,Feiticeiro,Mago'],['Reparo',0,'Artífice'],
    ['Escudo Arcano',1,'Feiticeiro,Mago'],['Mísseis Mágicos',1,'Feiticeiro,Mago'],['Curar Ferimentos',1,'Artífice,Bardo,Clérigo,Druida,Paladino,Patrulheiro'],['Palavra Curativa',1,'Bardo,Clérigo,Druida'],['Bênção',1,'Clérigo,Paladino'],['Escudo da Fé',1,'Clérigo,Paladino'],['Favor Divino',1,'Paladino'],['Duelo Compelido',1,'Paladino'],['Destruição Cauterizante',1,'Paladino'],['Danação',1,'Bruxo'],['Armadura de Agathys',1,'Bruxo'],['Sono',1,'Bardo,Feiticeiro,Mago'],['Detectar Magia',1,'Artífice,Bardo,Clérigo,Druida,Paladino,Patrulheiro,Feiticeiro,Mago'],['Enfeitiçar Pessoa',1,'Bardo,Bruxo,Druida,Feiticeiro,Mago'],['Onda Trovejante',1,'Bardo,Druida,Feiticeiro,Mago'],['Mãos Flamejantes',1,'Feiticeiro,Mago'],['Armadura Arcana',1,'Feiticeiro,Mago'],['Disparo Guia',1,'Clérigo'],['Ferir',1,'Clérigo'],['Marca do Caçador',1,'Patrulheiro'],['Falar com Animais',1,'Bardo,Druida,Patrulheiro'],['Emaranhar',1,'Druida'],['Névoa Obscurecente',1,'Druida,Feiticeiro,Mago'],['Proteção contra o Mal e o Bem',1,'Clérigo,Paladino,Bruxo,Mago'],['Santuário',1,'Clérigo'],['Comando',1,'Clérigo,Paladino'],['Riso Histérico',1,'Bardo,Mago'],['Queda Suave',1,'Feiticeiro,Mago'],['Identificação',1,'Bardo,Mago'],['Repreensão Infernal',1,'Bruxo'],['Raio de Bruxa',1,'Bruxo,Feiticeiro,Mago'],['Golpe Trovejante',1,'Paladino'],['Destruição Divina',1,'Paladino'],['Graxa',1,'Artífice,Mago'],['Fogo Feérico',1,'Artífice,Bardo,Druida'],['Golpe Enredante',1,'Paladino,Patrulheiro'],
    ['Passo Nebuloso',2,'Bruxo,Feiticeiro,Mago'],['Invisibilidade',2,'Artífice,Bardo,Bruxo,Feiticeiro,Mago'],['Espada Flamejante',2,'Druida'],['Restauração Menor',2,'Bardo,Clérigo,Druida,Paladino,Patrulheiro'],['Arma Espiritual',2,'Clérigo'],['Segurar Pessoa',2,'Bardo,Clérigo,Druida,Feiticeiro,Bruxo,Mago'],['Sugestão',2,'Bardo,Bruxo,Feiticeiro,Mago'],['Teia',2,'Feiticeiro,Mago'],['Escuridão',2,'Bruxo,Feiticeiro,Mago'],['Aprimorar Atributo',2,'Bardo,Clérigo,Druida,Feiticeiro'],['Auxílio',2,'Clérigo,Paladino'],['Localizar Objeto',2,'Bardo,Clérigo,Druida,Mago'],['Passos sem Pegadas',2,'Druida,Patrulheiro'],['Crescer Espinhos',2,'Druida,Patrulheiro'],['Flecha Ácida',2,'Mago'],['Raio Ardente',2,'Feiticeiro,Mago'],['Despedaçar',2,'Bardo,Bruxo,Feiticeiro,Mago'],['Força Fantasmagórica',2,'Bardo,Feiticeiro,Mago'],['Imagem Espelhada',2,'Bruxo,Feiticeiro,Mago'],['Nublar',2,'Feiticeiro,Mago'],['Levitação',2,'Feiticeiro,Mago'],['Visão no Escuro',2,'Druida,Patrulheiro,Feiticeiro,Mago'],['Zona da Verdade',2,'Bardo,Clérigo,Paladino'],['Silêncio',2,'Bardo,Clérigo,Patrulheiro'],['Oração de Cura',2,'Clérigo,Paladino'],['Encontrar Montaria',2,'Paladino'],
    ['Bola de Fogo',3,'Feiticeiro,Mago'],['Relâmpago',3,'Feiticeiro,Mago'],['Contramágica',3,'Bruxo,Feiticeiro,Mago'],['Dissipar Magia',3,'Artífice,Bardo,Clérigo,Druida,Paladino,Patrulheiro,Feiticeiro,Bruxo,Mago'],['Voo',3,'Bruxo,Feiticeiro,Mago'],['Revivificar',3,'Artífice,Clérigo,Druida,Paladino'],['Espíritos Guardiões',3,'Clérigo'],['Aceleração',3,'Feiticeiro,Mago'],['Lentidão',3,'Feiticeiro,Mago'],['Medo',3,'Bardo,Bruxo,Feiticeiro,Mago'],['Hipnose',3,'Bardo,Bruxo,Feiticeiro,Mago'],['Falar com os Mortos',3,'Bardo,Clérigo'],['Luz do Dia',3,'Clérigo,Druida,Paladino,Patrulheiro,Feiticeiro'],['Respirar na Água',3,'Druida,Patrulheiro,Feiticeiro,Mago'],['Andar na Água',3,'Clérigo,Druida,Patrulheiro,Feiticeiro'],['Proteção contra Energia',3,'Artífice,Clérigo,Druida,Patrulheiro,Feiticeiro,Mago'],['Nevasca',3,'Druida,Feiticeiro,Mago'],['Chuva de Granizo',3,'Druida'],['Convocar Animais',3,'Druida,Patrulheiro'],['Imagem Maior',3,'Bardo,Bruxo,Feiticeiro,Mago'],['Piscar',3,'Feiticeiro,Mago'],['Forma Gasosa',3,'Bruxo,Feiticeiro,Mago'],
    ['Polimorfia',4,'Bardo,Druida,Feiticeiro,Mago'],['Muralha de Fogo',4,'Druida,Feiticeiro,Mago'],['Banimento',4,'Clérigo,Paladino,Bruxo,Feiticeiro,Mago'],['Porta Dimensional',4,'Bardo,Bruxo,Feiticeiro,Mago'],['Tentáculos Negros',4,'Mago'],['Invisibilidade Maior',4,'Bardo,Bruxo,Feiticeiro,Mago'],['Guardião da Fé',4,'Clérigo'],['Pele de Pedra',4,'Druida,Patrulheiro,Feiticeiro,Mago'],['Confusão',4,'Bardo,Druida,Feiticeiro,Mago'],['Tempestade de Gelo',4,'Druida,Feiticeiro,Mago'],['Curar Ferimentos em Massa',5,'Bardo,Clérigo,Druida'],['Reviver os Mortos',5,'Bardo,Clérigo,Paladino'],['Cone de Frio',5,'Feiticeiro,Mago'],['Muralha de Força',5,'Mago'],['Segurar Monstro',5,'Bardo,Bruxo,Feiticeiro,Mago'],['Desintegrar',6,'Feiticeiro,Mago'],['Cura Completa',6,'Bardo,Clérigo,Druida'],['Teletransporte',7,'Bardo,Feiticeiro,Mago'],['Palavra de Poder: Atordoar',8,'Bardo,Bruxo,Feiticeiro,Mago'],['Desejo',9,'Feiticeiro,Mago'],['Palavra de Poder: Matar',9,'Bardo,Bruxo,Feiticeiro,Mago'],['Ressurreição Verdadeira',9,'Clérigo,Druida'],['Parar o Tempo',9,'Feiticeiro,Mago'],
  ].map(([name,level,classes])=>({name,level,classes:classes.split(',')}));
  const NAMES = ['Aelar','Bryn','Cael','Dalia','Eira','Fenris','Gwen','Haldor','Iris','Joren','Kaia','Lian','Mira','Nils','Odessa','Perin','Quinn','Rhea','Soren','Talia','Ulf','Vera','Wren','Yara','Zane','Aurelia','Bram','Celia','Dorian','Elowen','Faelan','Greta','Hugo','Isolde','Jasper','Kira','Lucan','Maelis','Nadia','Orin','Priya','Rowan','Selene','Theron','Uma','Viktor','Willow','Xander','Ysolde','Zephyr'];
  const ALIGNMENTS = ['Leal e Bom','Neutro e Bom','Caótico e Bom','Leal e Neutro','Neutro','Caótico e Neutro','Leal e Mau','Neutro e Mau','Caótico e Mau'];

  function armorClass(c) {
    if (c.acMode !== 'auto') return { value: c.armorClass, why: 'manual' };
    const dex = mod(c.abilities.dex);
    let base, why;
    const armor = ARMORS[c.equippedArmor] || ARMORS['Nenhuma'];
    if (!c.equippedArmor || c.equippedArmor === 'Nenhuma') {
      if (c.className === 'Bárbaro') { base = 10 + dex + mod(c.abilities.con); why = 'Defesa sem Armadura (10+Des+Con)'; }
      else if (c.className === 'Monge') { base = 10 + dex + mod(c.abilities.wis); why = 'Defesa sem Armadura (10+Des+Sab)'; }
      else { base = 10 + dex; why = 'sem armadura (10+Des)'; }
    } else {
      // Pesada ignora Destreza por completo: Des negativa não derruba a CA.
      const cap = armor.kind === 'pesada' ? 0
        : armor.dexCap == null ? dex : Math.min(dex, armor.dexCap);
      base = armor.base + cap; why = c.equippedArmor + ' ' + armor.base + (cap ? ' + Des ' + cap : '');
      if (c.className === 'Monge') why += ' (monge perde Defesa sem Armadura)';
    }
    let extra = 0; const parts = [];
    const armorMagic = Math.max(0, Math.min(3, parseInt(c.armorMagicBonus, 10) || 0));
    if (armorMagic && c.equippedArmor && c.equippedArmor !== 'Nenhuma') {
      extra += armorMagic; parts.push('armadura +' + armorMagic);
    }
    if (c.equippedShield) {
      extra += 2; parts.push('escudo +2');
      const shieldMagic = Math.max(0, Math.min(3, parseInt(c.shieldMagicBonus, 10) || 0));
      if (shieldMagic) { extra += shieldMagic; parts.push('escudo +' + shieldMagic); }
    }
    if (c.acBonus) { extra += +c.acBonus; parts.push('bônus ' + (+c.acBonus > 0 ? '+' : '') + c.acBonus); }
    return { value: base + extra, why: why + (parts.length ? ' · ' + parts.join(' · ') : '') };
  }
  // Classe fora do livro (homebrew): a ficha guarda dado de vida,
  // tipo de conjuração e atributo em classes[0] (Oficina/criação
  // guiada) — o motor usa isso em vez de fingir que não conjura.
  function classDefOf(c) {
    if (CLASSES[c.className]) return CLASSES[c.className];
    const entry = (c.classes || []).find(e => e && e.name === c.className) || (c.classes || [])[0];
    if (!entry) return {};
    const caster = entry.caster && entry.caster !== 'none' ? entry.caster : null;
    return { die: [6, 8, 10, 12].includes(+entry.hitDie) ? +entry.hitDie : 8,
      cast: caster ? { ab: AB.includes(entry.ability) ? entry.ability : 'cha', type: caster } : null,
      cantrips: l => !caster ? 0 : (caster === 'half' || caster === 'third') ? (l >= 3 ? 2 : 0)
        : (l >= 10 ? 4 : l >= 4 ? 3 : 2),
      prepared: (l, ch) => !caster ? 0
        : caster === 'half' ? [2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12][l-1]
        : caster === 'pact' ? [2,3,4,5,6,7,8,9,10,10,11,11,12,12,13,13,14,14,15,15][l-1]
        : caster === 'third' ? (l < 3 ? 0 : Math.max(1, Math.floor((l + 2) / 3) + 1))
        : Math.max(1, l + mod(ch.abilities[AB.includes(entry.ability) ? entry.ability : 'cha'])),
      resources: () => [] };
  }
  function hpMaxAuto(c) {
    const cls = classDefOf(c);
    if (!cls.die) return c.hpMax;
    const con = mod(c.abilities.con);
    const per = Math.max(1, Math.floor(cls.die/2) + 1 + con);
    let hp = Math.max(1, cls.die + con) + per * (c.level - 1);
    const sp = SPECIES[c.species];
    if (sp && sp.hpPerLevel) hp += sp.hpPerLevel * c.level;
    return hp;
  }
  function derive(c) {
    const prof = profForLevel(c.level || 1);
    const cls = classDefOf(c);
    const saves = {}; AB.forEach(k => saves[k] = mod(c.abilities[k]) + ((c.saveProficiencies||{})[k] ? prof : 0));
    const skills = {};
    (typeof SKILLS !== 'undefined' ? SKILLS : []).forEach(([name, ab]) => {
      skills[name] = mod(c.abilities[ab]) + ((c.skills||{})[name] || 0) * prof;
    });
    const cast = cls.cast;
    const spellAtk = cast ? prof + mod(c.abilities[cast.ab]) : null;
    return {
      prof, mods: Object.fromEntries(AB.map(k=>[k,mod(c.abilities[k])])),
      ac: armorClass(c), hpMaxAuto: hpMaxAuto(c),
      initiative: mod(c.abilities.dex) + ((c.feats||[]).some(f=>/alerta|alert/i.test(f)) ? prof : 0),
      passivePerception: 10 + (skills['Percepção']||0),
      passiveInvestigation: 10 + (skills['Investigação']||0),
      passiveInsight: 10 + (skills['Intuição']||0),
      saves, skills,
      spellAtk: c.spellStatsManual ? c.spellAttackBonus : spellAtk,
      spellDc: c.spellStatsManual ? c.spellSaveDc : (spellAtk == null ? null : 8 + spellAtk),
      castAbility: cast ? cast.ab : null,
      hitDie: cls.die || 8,
      speed: c.speed || (SPECIES[c.species]||{}).speed || '9 m',
      resources: cls.resources ? cls.resources(c.level || 1, c) : [],
      cantripsKnown: cls.cantrips ? cls.cantrips(c.level || 1) : 0,
      preparedMax: cls.prepared ? cls.prepared(c.level || 1, c) : 0,
    };
  }
  // Ataque estruturado a partir de arma equipada
  function weaponAttack(c, weaponName, opts) {
    opts = opts || {};
    const w = WEAPONS[weaponName]; if (!w) return null;
    const prof = profForLevel(c.level || 1);
    const finesse = w.props.includes('acuidade');
    let ab = w.kind === 'ranged' ? 'dex' : 'str';
    if (finesse && mod(c.abilities.dex) > mod(c.abilities.str)) ab = 'dex';
    if (opts.ability) ab = opts.ability;
    const m = mod(c.abilities[ab]);
    const magic = +opts.magicBonus || 0;
    const bonus = m + (opts.proficient === false ? 0 : prof) + magic;
    const flat = w.flat ? (+w.dmg + m + magic) : null;
    const dmg = w.flat ? String(flat) : w.dmg + ((m + magic) ? ((m + magic) > 0 ? '+' : '') + (m + magic) : '');
    return { name: weaponName + (magic ? ' +' + magic : ''), weapon: weaponName, ability: ab,
      bonus, damage: dmg, damageType: w.type, kind: w.kind, mastery: w.mastery,
      props: w.props.join(', '), magicBonus: magic, proficient: opts.proficient !== false, auto: true };
  }
  function refreshAutoAttacks(c) {
    (c.attacks || []).forEach(a => {
      if (a.auto && a.weapon && WEAPONS[a.weapon]) {
        const fresh = weaponAttack(c, a.weapon, a);
        Object.assign(a, fresh, { id: a.id });
      }
    });
    return c;
  }
  // Espaços de magia por tipo de conjurador (espelho da tabela do
  // servidor), pra ficha atualizar os derivados ao trocar de
  // classe/subclasse sem esperar o próximo descanso/subida.
  const SLOT_TABLE = {
    full: [[2],[3],[4,2],[4,3],[4,3,2],[4,3,3],[4,3,3,1],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2,1],[4,3,3,3,2,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1],[4,3,3,3,2,1,1,1,1],[4,3,3,3,3,1,1,1,1],[4,3,3,3,3,2,1,1,1],[4,3,3,3,3,2,2,1,1]],
    half: [[2],[2],[3],[3],[4,2],[4,2],[4,3],[4,3],[4,3,2],[4,3,2],[4,3,3],[4,3,3],[4,3,3,1],[4,3,3,1],[4,3,3,2],[4,3,3,2],[4,3,3,3,1],[4,3,3,3,1],[4,3,3,3,2],[4,3,3,3,2]],
    pact: [[1],[2],[2],[2],[2],[2],[2],[2],[2],[2],[3],[3],[3],[3],[3],[3],[4],[4],[4],[4]],
    third: [[],[],[2],[3],[3],[3],[4,2],[4,2],[4,2],[4,3],[4,3],[4,3],[4,3,2],[4,3,2],[4,3,2],[4,3,3],[4,3,3],[4,3,3],[4,3,3,1],[4,3,3,1]],
  };
  function slotsFor(c, oldSlots) {
    const cls = classDefOf(c);
    let kind = cls.cast ? cls.cast.type : null;
    // Subclasse de terço-conjurador (Cavaleiro Arcano / Trapaceiro Arcano).
    if (!kind && /arcano/i.test(c.subclass || '') &&
        ['Guerreiro', 'Ladino'].includes(c.className)) kind = 'third';
    if (!kind || !SLOT_TABLE[kind]) return [];
    const level = Math.max(1, Math.min(20, +c.level || 1));
    const row = SLOT_TABLE[kind][level - 1] || [];
    const usedOf = (lvl, pact) => {
      const old = (oldSlots || []).find(x => x.level === lvl && !!x.pact === !!pact);
      return old ? Math.max(0, parseInt(old.used, 10) || 0) : 0;
    };
    if (kind === 'pact') {
      const lvl = Math.min(5, Math.ceil(level / 2));
      return row.length ? [{ level: lvl, max: row[0],
        used: Math.min(usedOf(lvl, false), row[0]) }] : [];
    }
    return row.map((max, i) => ({ level: i + 1, max,
      used: Math.min(usedOf(i + 1, false), max) }));
  }
  // Efeitos de condições sobre rolagens (vantagem/desvantagem sugerida)
  function conditionMode(c, kind) {
    const conds = c.conditions || [];
    const has = n => conds.includes(n);
    if (kind === 'attack') {
      if (['Cego','Caído','Contido','Envenenado','Amedrontado'].some(has)) return 'dis';
      if (has('Invisível')) return 'adv';
    }
    if (kind === 'check') {
      if (has('Envenenado') || has('Amedrontado')) return 'dis';
    }
    if (kind === 'save-dex' && (has('Contido') || has('Atordoado') || has('Paralisado') || has('Inconsciente'))) return 'dis';
    if ((kind === 'save-str') && ['Atordoado','Paralisado','Inconsciente'].some(has)) return 'dis';
    return null;
  }
  return { AB, AB_PT, mod, profForLevel, CLASSES, SPECIES, BACKGROUNDS, WEAPONS, ARMORS,
    CONDITIONS, SPELLS, NAMES, ALIGNMENTS, derive, weaponAttack, refreshAutoAttacks, conditionMode, slotsFor };
})();
