// Biblioteca CODEX: nomes PT/EN, resumo curto próprio e link ao 5etools.
// Sem texto protegido copiado. Categorias principais do D&D 2024.
const LIB = [];
function add(cat, pt, en, page, summary, extra) {
  LIB.push(Object.assign({ cat, pt, en, summary: summary || '', url: 'https://5e.tools/' + page + '.html#' + encodeURIComponent(en.toLowerCase()) + '_xphb' }, extra || {}));
}
[['Artífice','Artificer','dado de vida d8 · atributo principal Inteligência · resistências Constituição e Inteligência · 2 perícias · armaduras leves/médias e escudos, armas simples · meio-conjurador desde o 1º nível (2 truques + Consertar, 2 magias preparadas, até 15) que replica itens mágicos a partir de planos (4 planos/2 itens no 2º nível, até 8/6 no 18º) · subclasse no 3º nível'],
['Bárbaro','Barbarian','dado de vida d12 · Força · resistências Força e Constituição · 2 perícias · armaduras leves/médias e escudos, armas simples e marciais · Fúria (resistência a dano físico e dano extra com Força), Defesa sem Armadura (CA 10 + Des + Con), maestria em 2 armas corpo a corpo e Ataque Extra no 5º · subclasse no 3º'],
['Bardo','Bard','dado de vida d8 · Carisma · resistências Destreza e Carisma · 3 perícias quaisquer · armadura leve, armas simples · conjurador completo (2 truques, 4 preparadas, até 22) com Inspiração de Bardo (d6, sobe até d12) e Segredos Mágicos no 10º · subclasse no 3º'],
['Bruxo','Warlock','dado de vida d8 · Carisma · resistências Sabedoria e Carisma · 2 perícias · armadura leve, armas simples · Magia de Pacto: poucos espaços, todos do maior nível (até 5º) e recuperados em descanso curto; 2 truques, 2 preparadas (até 15), invocações místicas (1 no 1º, até 10) e Arcano Místico de 6º–9º · subclasse (patrono) no 3º'],
['Clérigo','Cleric','dado de vida d8 · Sabedoria · resistências Sabedoria e Carisma · 2 perícias · armaduras leves/médias e escudos, armas simples · conjurador completo (3 truques, 4 preparadas da lista inteira, até 22), Ordem Divina no 1º e Canalizar Divindade no 2º (Expulsar Mortos-Vivos e Centelha Divina) · subclasse (domínio) no 3º'],
['Druida','Druid','dado de vida d8 · Sabedoria · resistências Inteligência e Sabedoria · 2 perícias · armadura leve e escudos, armas simples · conjurador completo (2 truques, 4 preparadas da lista inteira, até 22), Ordem Primal no 1º e Forma Selvagem no 2º (2 usos, até 4) · subclasse (círculo) no 3º'],
['Feiticeiro','Sorcerer','dado de vida d6 · Carisma · resistências Constituição e Carisma · 2 perícias · sem armadura, armas simples · conjurador completo (4 truques, 2 preparadas, até 22) com Feitiçaria Inata, Pontos de Feitiçaria = nível e metamagia (2 opções no 2º, 4 no 10º, 6 no 17º) · subclasse (origem) no 3º'],
['Guerreiro','Fighter','dado de vida d10 · Força ou Destreza · resistências Força e Constituição · 2 perícias · todas as armaduras e escudos, armas simples e marciais · Estilo de Luta, Retomar o Fôlego (1d10 + nível), maestria em 3 armas (até 6), Surto de Ação e até 4 ataques na ação Atacar no 20º; talentos extras no 6º e 14º · subclasse no 3º'],
['Ladino','Rogue','dado de vida d8 · Destreza · resistências Destreza e Inteligência · 4 perícias · armadura leve, armas simples e marciais de acuidade/leve · Ataque Furtivo (1d6, até 10d6), expertise em 2 perícias (4 no 6º), Ação Astuta, maestria em 2 armas e talento extra no 10º · subclasse no 3º'],
['Mago','Wizard','dado de vida d6 · Inteligência · resistências Inteligência e Sabedoria · 2 perícias · sem armadura, armas simples · conjurador completo do grimório (3 truques, 4 preparadas, até 25; grimório começa com 6 magias e ganha 2 por nível), Recuperação Arcana e rituais direto do grimório · subclasse (escola) no 3º'],
['Monge','Monk','dado de vida d8 · Destreza e Sabedoria · resistências Força e Destreza · 2 perícias · sem armadura nem escudo (CA 10 + Des + Sab), armas simples e marciais leves · Artes Marciais (d6, até d12), Pontos de Foco = nível, Ataque Extra no 5º e deslocamento extra sem armadura · subclasse (tradição) no 3º'],
['Paladino','Paladin','dado de vida d10 · Força e Carisma · resistências Sabedoria e Carisma · 2 perícias · todas as armaduras e escudos, armas simples e marciais · meio-conjurador desde o 1º nível (2 preparadas, até 15), Imposição de Mãos (reserva 5 × nível, ação bônus), Destruição Divina, maestria em 2 armas e Aura de Proteção no 6º · subclasse (juramento) no 3º'],
['Patrulheiro','Ranger','dado de vida d10 · Destreza e Sabedoria · resistências Força e Destreza · 3 perícias · armaduras leves/médias e escudos, armas simples e marciais · meio-conjurador desde o 1º nível (2 preparadas, até 15), Marca do Caçador gratuita (usos = proficiência), expertise e maestria em 2 armas · subclasse no 3º']]
 .forEach(([pt,en,s])=>add('Classe',pt,en,'classes',s));
[['Humano','Human','versátil: Inspiração Heroica diária, uma perícia e um talento de origem extra'],
 ['Elfo','Elf','linhagem feérica, transe em vez de sono, sentidos aguçados e magia da linhagem'],
 ['Anão','Dwarf','resistente a veneno, visão no escuro ampliada e faro para pedra'],
 ['Halfling','Halfling','pequeno e sortudo: rerrola 1s em testes de d20 e atravessa espaços de criaturas maiores'],
 ['Gnomo','Gnome','mente astuta com vantagem em resistências mentais e magia de linhagem'],
 ['Meio-Orc','Orc','Médio, 9 m, visão no escuro 36 m: Resistência Implacável (fica com 1 PV em vez de cair a 0, 1×/descanso longo) e Disparada Adrenal (ação bônus: Disparada + PV temporários iguais à proficiência, usos = proficiência)'],
 ['Tiefling','Tiefling','legado infernal com resistência e magias ligadas ao plano de origem'],
 ['Draconato','Dragonborn','sopro dracônico, resistência ao tipo do ancestral e voo temporário em níveis altos'],
 ['Aasimar','Aasimar','Médio, 9 m, visão no escuro 18 m: resistência a dano necrótico e radiante, Mãos Curativas (d4s iguais à proficiência, 1×/descanso longo), truque Luz e Revelação Celestial no 3º nível (asas, resplendor ou mortalha necrótica por 1 minuto)'],
 ['Golias','Goliath','Médio (2,1–2,4 m), 10,5 m: Dom do Ancestral Gigante conforme a linhagem (usos = proficiência), Porte Poderoso (vantagem para encerrar Agarrado, conta um tamanho maior para carga) e Forma Grande no 5º nível']]
 .forEach(([pt,en,s])=>add('Espécie',pt,en,'races','Espécie jogável do Livro do Jogador 2024: ' + s + '.'));
[['Acólito','Acolyte','atributos Inteligência/Sabedoria/Carisma (+2/+1 ou +1/+1/+1) · talento Iniciado em Magia (lista de Clérigo) · perícias Intuição e Religião · ferramenta: suprimentos de calígrafo · equipamento do antecedente ou 50 PO'],
['Artesão','Artisan','atributos Força/Destreza/Inteligência · talento Artesão (Crafter) · perícias Investigação e Persuasão · ferramenta: um tipo de ferramentas de artesão · equipamento ou 50 PO'],
['Artista','Entertainer','atributos Força/Destreza/Carisma · talento Músico · perícias Acrobacia e Atuação · ferramenta: um instrumento musical · equipamento ou 50 PO'],
['Camponês','Farmer','atributos Força/Constituição/Sabedoria · talento Duro na Queda · perícias Lidar com Animais e Natureza · ferramenta: ferramentas de carpinteiro · equipamento ou 50 PO'],
['Charlatão','Charlatan','atributos Destreza/Constituição/Carisma · talento Habilidoso · perícias Enganação e Prestidigitação · ferramenta: kit de falsificação · equipamento ou 50 PO'],
['Criminoso','Criminal','atributos Destreza/Constituição/Inteligência · talento Alerta · perícias Prestidigitação e Furtividade · ferramenta: ferramentas de ladrão · equipamento ou 50 PO'],
['Eremita','Hermit','atributos Constituição/Sabedoria/Carisma · talento Curandeiro · perícias Medicina e Religião · ferramenta: kit de herbalismo · equipamento ou 50 PO'],
['Escriba','Scribe','atributos Destreza/Inteligência/Sabedoria · talento Habilidoso · perícias Investigação e Percepção · ferramenta: suprimentos de calígrafo · equipamento ou 50 PO'],
['Guarda','Guard','atributos Força/Inteligência/Sabedoria · talento Alerta · perícias Atletismo e Percepção · ferramenta: um jogo de tabuleiro · equipamento ou 50 PO'],
['Guia','Guide','atributos Destreza/Constituição/Sabedoria · talento Iniciado em Magia (lista de Druida) · perícias Furtividade e Sobrevivência · ferramenta: ferramentas de cartógrafo · equipamento ou 50 PO'],
['Marinheiro','Sailor','atributos Força/Destreza/Sabedoria · talento Brigão de Taverna · perícias Acrobacia e Percepção · ferramenta: ferramentas de navegador · equipamento ou 50 PO'],
['Mercador','Merchant','atributos Constituição/Inteligência/Carisma · talento Sortudo · perícias Lidar com Animais e Persuasão · ferramenta: ferramentas de navegador · equipamento ou 50 PO'],
['Nobre','Noble','atributos Força/Inteligência/Carisma · talento Habilidoso · perícias História e Persuasão · ferramenta: um jogo de tabuleiro · equipamento ou 50 PO'],
['Sábio','Sage','atributos Constituição/Inteligência/Sabedoria · talento Iniciado em Magia (lista de Mago) · perícias Arcanismo e História · ferramenta: suprimentos de calígrafo · equipamento ou 50 PO'],
['Soldado','Soldier','atributos Força/Destreza/Constituição · talento Atacante Selvagem · perícias Atletismo e Intimidação · ferramenta: um jogo de tabuleiro · equipamento ou 50 PO'],
['Viajante','Wayfarer','atributos Destreza/Sabedoria/Carisma · talento Sortudo · perícias Intuição e Furtividade · ferramenta: ferramentas de ladrão · equipamento ou 50 PO']]
 .forEach(([pt,en,s])=>add('Antecedente',pt,en,'backgrounds','Antecedente 2024: ' + s + '.'));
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
 ['Empunhadura Dupla','Dual Wielder','Geral','Talento geral (4º nível+, pré-requisito: Força ou Destreza 13). +1 Força ou Destreza; ao atacar com arma leve, pode fazer um ataque extra na ação bônus com outra arma corpo a corpo que não seja de duas mãos, e saca/guarda duas armas de uma vez.'],
 ['Durável','Durable','Geral','Talento geral (4º nível+). +1 Constituição; ação bônus para gastar um Dado de Vida e recuperar PV, e vantagem em testes de resistência contra morte.'],
 ['Adepto Elemental','Elemental Adept','Geral','Talento geral (4º nível+, pré-requisito: conjuração). Escolha um tipo de dano elemental: suas magias ignoram resistência a ele e 1s nos dados de dano viram 2.'],
 ['Toque Feérico','Fey Touched','Geral','Talento geral (4º nível+). +1 em atributo mental, aprende Passo Nebuloso e uma magia de 1º nível de Adivinhação ou Encantamento, cada uma grátis 1×/descanso longo.'],
 ['Agarrador','Grappler','Geral','Talento geral (4º nível+). +1 Força ou Destreza, vantagem para atacar quem você agarrou, arrasta sem custo extra e pode agarrar e causar dano no mesmo golpe desarmado.'],
 ['Mestre em Armas Pesadas','Great Weapon Master','Geral','Talento geral (4º nível+, pré-requisito: Força 13). +1 Força; ao acertar com arma pesada na ação Atacar, soma a proficiência ao dano (1×/turno) e, ao causar crítico ou reduzir um inimigo a 0 PV com arma corpo a corpo, ganha um ataque extra na ação bônus. (Não existe mais a opção −5/+10 de 2014.)'],
 ['Armadura Pesada','Heavily Armored','Geral','Talento geral (4º nível+, pré-requisito: treino com armadura média). +1 Força ou Constituição e proficiência com armaduras pesadas.'],
 ['Mestre em Armadura Pesada','Heavy Armor Master','Geral','Talento geral (4º nível+). +1 Força; usando armadura pesada, reduz dano de concussão, cortante e perfurante não mágico pelo bônus de proficiência.'],
 ['Líder Inspirador','Inspiring Leader','Geral','Talento geral (4º nível+). +1 Sabedoria ou Carisma; discurso de 10 minutos dá PV temporários a até seis aliados.'],
 ['Mente Aguçada','Keen Mind','Geral','Talento geral (4º nível+). +1 Inteligência, ação bônus para estudar, sempre sabe o norte, as horas até o amanhecer/anoitecer e lembra de tudo das últimas 30 dias.'],
 ['Armadura Leve','Lightly Armored','Geral','Talento geral (4º nível+). +1 Força ou Destreza e proficiência com armaduras leves e escudos.'],
 ['Matador de Magos','Mage Slayer','Geral','Talento geral (4º nível+). +1 Força ou Destreza; 1×/descanso curto, transforma uma resistência de Inteligência, Sabedoria ou Carisma que falhou em sucesso, e acertos seus atrapalham a concentração do alvo.'],
 ['Mestre em Armadura Média','Medium Armor Master','Geral','Talento geral (4º nível+, pré-requisito: treino com armadura média). +1 Força ou Destreza; com armadura média, soma até +3 de Destreza à CA e sem desvantagem em Furtividade.'],
 ['Armadura Média','Moderately Armored','Geral','Talento geral (4º nível+, pré-requisito: treino com armadura leve). +1 Força ou Destreza e proficiência com armaduras médias.'],
 ['Combatente Montado','Mounted Combatant','Geral','Talento geral (4º nível+). +1 Força, Destreza ou Sabedoria; vantagem contra criaturas menores que a montaria, protege a montaria de dano e redireciona ataques contra ela para você.'],
 ['Observador','Observant','Geral','Talento geral (4º nível+). +1 Inteligência ou Sabedoria, ação bônus para procurar, lê lábios e soma a proficiência à Percepção passiva e Investigação passiva.'],
 ['Perfurador','Piercer','Geral','Talento geral (4º nível+). +1 Força ou Destreza; rerrola um dado de dano perfurante por turno e crítico causa um dado extra desse dano.'],
 ['Envenenador','Poisoner','Geral','Talento geral (4º nível+). +1 Destreza ou Inteligência, proficiência com kit de envenenador, fabrica veneno que ignora resistência e aplica veneno na ação bônus.'],
 ['Mestre em Armas de Haste','Polearm Master','Geral','Talento geral (4º nível+). +1 Força ou Destreza; ataque extra com a haste na ação bônus e ataque de oportunidade quando um inimigo entra no seu alcance.'],
 ['Resiliente','Resilient','Geral','Talento geral (4º nível+). +1 em um atributo à escolha e proficiência nas resistências desse atributo.'],
 ['Conjurador Ritual','Ritual Caster','Geral','Talento geral (4º nível+). +1 em atributo mental e um livro de rituais com magias de ritual de 1º nível, que pode ampliar copiando magias encontradas.'],
 ['Sentinela','Sentinel','Geral','Talento geral (4º nível+). +1 Força ou Destreza; ataque de oportunidade reduz o deslocamento do alvo a 0, ignora Desengajar e reage a ataques contra aliados próximos.'],
 ['Toque Sombrio','Shadow Touched','Geral','Talento geral (4º nível+). +1 em atributo mental, aprende Invisibilidade e uma magia de 1º nível de Ilusão ou Necromancia, cada uma grátis 1×/descanso longo.'],
 ['Atirador de Elite','Sharpshooter','Geral','Talento geral (4º nível+, pré-requisito: Destreza 13). +1 Destreza; ataques à distância ignoram meia cobertura e três quartos de cobertura, sem desvantagem em alcance longo nem por atirar com inimigo a 1,5 m. (Não existe mais a opção −5/+10 de 2014.)'],
 ['Mestre em Escudo','Shield Master','Geral','Talento geral (4º nível+, pré-requisito: treino com escudo). +1 Força; ao acertar um ataque corpo a corpo, empurra o alvo 1,5 m ou o derruba com o escudo (resistência de Força, 1×/turno) e soma o bônus do escudo a resistências de Destreza contra efeitos de alvo único.'],
 ['Especialista em Perícia','Skill Expert','Geral','Talento geral (4º nível+). +1 em um atributo, proficiência em uma perícia e expertise em uma perícia que já domina.'],
 ['Furtivo','Skulker','Geral','Talento geral (4º nível+). +1 Destreza, visão no escuro ampliada, vantagem em Furtividade em combate e errar um tiro não revela sua posição.'],
 ['Cortador','Slasher','Geral','Talento geral (4º nível+). +1 Força ou Destreza; dano cortante reduz o deslocamento do alvo uma vez por turno e crítico impõe desvantagem nos ataques dele.'],
 ['Veloz','Speedy','Geral','Talento geral (4º nível+). +1 Destreza ou Constituição, +3 m de deslocamento, terreno difícil não atrasa ao disparar e ataques de oportunidade contra você têm desvantagem.'],
 ['Atirador de Magia','Spell Sniper','Geral','Talento geral (4º nível+, pré-requisito: conjuração). +1 em atributo mental; magias de ataque ignoram cobertura parcial, sem desvantagem por conjurar colado e alcance aumentado.'],
 ['Telecinesia','Telekinetic','Geral','Talento geral (4º nível+). +1 em atributo mental, truque Mãos Mágicas invisível e empurrão telecinético na ação bônus.'],
 ['Telepatia','Telepathic','Geral','Talento geral (4º nível+). +1 em atributo mental, fala telepática com criaturas próximas e Detectar Pensamentos grátis 1×/descanso longo.'],
 ['Conjurador de Guerra','War Caster','Geral','Talento geral (4º nível+, pré-requisito: conjuração). +1 em atributo mental, vantagem para manter concentração, conjura com as mãos ocupadas e pode conjurar uma magia como ataque de oportunidade.'],
 ['Mestre em Armas','Weapon Master','Geral','Talento geral (4º nível+). +1 Força ou Destreza e a propriedade de maestria de um tipo de arma à escolha.'],
 ['Treinamento com Armas Marciais','Martial Weapon Training','Geral','Talento geral (4º nível+). +1 Força ou Destreza e proficiência com armas marciais, abrindo o arsenal completo para classes que só dominam armas simples.'],
 // --- Estilos de Luta (10) ---
 ['Arquearia','Archery','Estilo de Luta','Estilo de Luta. +2 nas jogadas de ataque com armas à distância, do arco longo à besta de mão.'],
 ['Combate Cego','Blind Fighting','Estilo de Luta','Estilo de Luta. Visão cega com alcance de 3 m: percebe criaturas e objetos ao redor mesmo sem enxergar, inclusive na escuridão total.'],
 ['Defesa','Defense','Estilo de Luta','Estilo de Luta. +1 na CA enquanto usa qualquer armadura, somando com escudo e demais bônus.'],
 ['Duelo','Dueling','Estilo de Luta','Estilo de Luta. +2 no dano ao empunhar uma arma corpo a corpo em uma mão e nenhuma outra arma.'],
 ['Combate com Armas Grandes','Great Weapon Fighting','Estilo de Luta','Estilo de Luta. Com arma de duas mãos ou versátil, trata 1s e 2s nos dados de dano como 3.'],
 ['Protetivo','Protection','Estilo de Luta','Estilo de Luta. Com escudo, usa a reação para impor desvantagem num ataque contra um aliado a até 1,5 m de você.'],
 ['Intercepção','Interception','Estilo de Luta','Estilo de Luta. Com escudo ou arma simples/marcial, usa a reação para reduzir em 1d10 + bônus de proficiência o dano de um acerto contra criatura a até 1,5 m de você.'],
 ['Combate com Armas de Arremesso','Thrown Weapon Fighting','Estilo de Luta','Estilo de Luta. Saque rápido de armas de arremesso e +2 no dano ao acertar um ataque à distância com uma delas.'],
 ['Combate com Duas Armas','Two-Weapon Fighting','Estilo de Luta','Estilo de Luta. Soma o modificador de atributo ao dano do ataque extra com a segunda arma.'],
 ['Combate Desarmado','Unarmed Fighting','Estilo de Luta','Estilo de Luta. Ataque desarmado causa 1d6 + Força (1d8 sem arma nem escudo nas mãos) e, no início do seu turno, 1d4 de dano numa criatura agarrada por você.'],
 // --- Dádivas Épicas (19º nível+) ---
 ['Dádiva da Recuperação','Boon of Recovery','Dádiva Épica','Dádiva Épica (19º nível+). +1 em um atributo; reserva de dados d10 igual a metade do nível para se curar como ação bônus e, ao cair a 0 PV, volta com metade do PV máximo 1×/descanso longo.'],
 ['Dádiva da Velocidade','Boon of Speed','Dádiva Épica','Dádiva Épica (19º nível+). +1 em um atributo, +9 m de deslocamento e escapa de agarrões e contenções como ação bônus.'],
 ['Dádiva do Espírito da Noite','Boon of the Night Spirit','Dádiva Épica','Dádiva Épica (19º nível+). +1 em um atributo, fica invisível na penumbra ou escuridão e resiste a dano necrótico.'],
 ['Dádiva da Proeza em Combate','Boon of Combat Prowess','Dádiva Épica','Dádiva Épica (19º nível+). +1 em um atributo; uma vez por turno, ao errar um ataque, pode transformar o erro em acerto.'],
 ['Dádiva da Viagem Dimensional','Boon of Dimensional Travel','Dádiva Épica','Dádiva Épica (19º nível+). +1 em um atributo; logo após a ação Atacar ou Magia, teletransporta até 9 m para um espaço visível desocupado.'],
 ['Dádiva da Resistência a Energia','Boon of Energy Resistance','Dádiva Épica','Dádiva Épica (19º nível+). +1 em um atributo, resistência a dois tipos de energia escolhidos (trocáveis no descanso longo) e reação para redirecionar dano desse tipo a outra criatura próxima.'],
 ['Dádiva do Destino','Boon of Fate','Dádiva Épica','Dádiva Épica (19º nível+). +1 em um atributo; quando você ou uma criatura a até 18 m passa ou falha num teste de d20, soma ou subtrai 2d4 do resultado (recarrega ao rolar Iniciativa ou ao fim de descanso curto ou longo).'],
 ['Dádiva da Fortitude','Boon of Fortitude','Dádiva Épica','Dádiva Épica (19º nível+). +1 em um atributo, PV máximo +40 e, uma vez por turno ao recuperar PV, recupera PV extras iguais ao modificador de Constituição.'],
 ['Dádiva da Ofensa Irresistível','Boon of Irresistible Offense','Dádiva Épica','Dádiva Épica (19º nível+). +1 Força ou Destreza; seu dano de concussão, cortante e perfurante ignora resistência e, ao rolar 20 num ataque, causa dano extra igual ao atributo aumentado.'],
 ['Dádiva da Habilidade','Boon of Skill','Dádiva Épica','Dádiva Épica (19º nível+). +1 em um atributo, proficiência em todas as perícias e expertise em uma perícia à escolha.'],
 ['Dádiva da Recordação de Magia','Boon of Spell Recall','Dádiva Épica','Dádiva Épica (19º nível+, conjurador). +1 Inteligência, Sabedoria ou Carisma; ao conjurar com espaço de 1º a 4º nível, rola 1d4 e, se sair o nível do espaço, ele não é gasto.'],
 ['Dádiva da Visão Verdadeira','Boon of Truesight','Dádiva Épica','Dádiva Épica (19º nível+). +1 em um atributo e visão verdadeira com alcance de 18 m, enxergando através de ilusões, escuridão mágica e invisibilidade.'],
];
FEATS.forEach(([pt,en,cat,desc])=>add('Talento',pt,en,'feats','Talento de ' + cat + ' — ' + desc, { tag: cat }));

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
  // Sharpshooter/Great Weapon Master: sem efeito automático — a opção
  // −5/+10 era de 2014 e não existe no D&D 2024.
  'War Caster':       { kind:'concentration',   label:'Vantagem na resistência de concentração' },
  'Resilient':        { kind:'saveProficiency', label:'Proficiência na resistência do atributo escolhido' },
};
// Apelidos aceitos na ficha (nome que o jogador pode ter digitado)
const FEAT_ALIASES = { 'robustez':'Tough', 'sortudo':'Lucky', 'habilidoso':'Skilled', 'alerta':'Alert',
  'iniciado em magia':'Magic Initiate', 'atirador de elite':'Sharpshooter',
  'mestre de armas pesadas':'Great Weapon Master', 'mestre em armas pesadas':'Great Weapon Master',
  'conjurador de guerra':'War Caster', 'resiliente':'Resilient',
  'combate as cegas':'Blind Fighting', 'interceptacao':'Interception',
  'arma de arremesso':'Thrown Weapon Fighting' };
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
[['Bola de Fogo','Fireball','3º nível · ação · alcance 45 m · esfera de 6 m de raio · resistência de Destreza (CD de conjuração): 8d6 de fogo, metade se passar · +1d6 por espaço acima do 3º · incendeia objetos inflamáveis não vestidos/carregados'],
['Mísseis Mágicos','Magic Missile','1º nível · ação · alcance 36 m · três dardos de força que acertam automaticamente (1d4+1 cada), em um ou mais alvos visíveis · +1 dardo por espaço acima do 1º · Escudo Arcano anula'],
['Curar Ferimentos','Cure Wounds','1º nível · ação · toque · restaura 2d8 + modificador de conjuração em PV · +2d8 por espaço acima do 1º'],
['Escudo Arcano','Shield','1º nível · reação ao ser acertado por ataque ou alvo de Mísseis Mágicos · +5 na CA até o início do seu próximo turno (inclusive contra o ataque que disparou) e nenhum dano de Mísseis Mágicos'],
['Golpe Certeiro','True Strike','truque · ação · componente: uma arma com que tenha proficiência · faz um ataque com essa arma usando o atributo de conjuração no ataque e no dano, que pode ser radiante ou do tipo normal · +1d6 radiante no 5º nível, 2d6 no 11º, 3d6 no 17º'],
['Proteção contra Lâminas','Blade Ward','truque · ação · você · concentração até 1 minuto · quem faz jogada de ataque contra você subtrai 1d4 do resultado'],
['Duelo Compelido','Compelled Duel','1º nível · ação bônus · alcance 9 m · concentração até 1 minuto · resistência de Sabedoria: se falhar, o alvo tem desvantagem em ataques contra outros que não você e deve passar em Sabedoria para se afastar mais de 9 m de você'],
['Destruição Cauterizante','Searing Smite','1º nível · ação bônus após acertar um ataque corpo a corpo · +1d6 de fogo no golpe e o alvo pega fogo: no início dos turnos dele, resistência de Constituição ou 1d6 de fogo (dura 1 minuto) · +1d6 por espaço acima do 1º'],
['Favor Divino','Divine Favor','1º nível · ação bônus · você · 1 minuto, sem concentração · seus ataques com arma causam +1d4 de dano radiante'],
['Bênção','Bless','1º nível · ação · alcance 9 m · concentração até 1 minuto · até três criaturas somam 1d4 em jogadas de ataque e testes de resistência · +1 criatura por espaço acima do 1º'],
['Sono','Sleep','1º nível · ação · alcance 18 m · esfera de 1,5 m de raio · concentração até 1 minuto · resistência de Sabedoria: quem falha fica Incapacitado e, se falhar de novo no fim do turno seguinte, Inconsciente pela duração; dano ou ação de aliado acorda'],
['Detectar Magia','Detect Magic','1º nível (ritual) · ação · você, emanação de 9 m · concentração até 10 minutos · sente presença de magia e pode usar a ação de Magia para ver auras e a escola de cada efeito visível'],
['Passo Nebuloso','Misty Step','2º nível · ação bônus · você · teleporta-se até 9 m para um espaço desocupado que possa ver'],
['Invisibilidade','Invisibility','2º nível · ação · toque · concentração até 1 hora · o alvo fica Invisível até atacar, causar dano ou conjurar uma magia · +1 criatura por espaço acima do 2º'],
['Relâmpago','Lightning Bolt','3º nível · ação · linha de 30 m × 1,5 m a partir de você · resistência de Destreza: 8d6 de dano elétrico, metade se passar · +1d6 por espaço acima do 3º'],
['Contramágica','Counterspell','3º nível · reação ao ver uma criatura a até 18 m conjurando · resistência de Constituição dela (CD igual à sua CD de magia): se falhar, a magia não tem efeito e o espaço não é gasto'],
['Dissipar Magia','Dispel Magic','3º nível · ação · alcance 36 m · encerra magias de nível igual ou menor que o espaço usado no alvo; para magias maiores, teste de atributo de conjuração (CD 10 + nível da magia)'],
['Voo','Fly','3º nível · ação · toque · concentração até 10 minutos · o alvo ganha voo de 18 m e pode pairar; se a magia acabar no ar, ele cai · +1 criatura por espaço acima do 3º'],
['Polimorfia','Polymorph','4º nível · ação · alcance 18 m · concentração até 1 hora · resistência de Sabedoria (voluntário passa): transforma em fera de ND igual ou menor que o nível/ND do alvo, com os PV da forma como reserva separada'],
['Revivificar','Revivify','3º nível · ação · toque · componente: diamante de 300 PO consumido · criatura morta há no máximo 1 minuto volta à vida com 1 PV'],
['Muralha de Fogo','Wall of Fire','4º nível · ação · alcance 36 m · concentração até 1 minuto · parede de até 18 m × 6 m × 30 cm; um lado causa 5d8 de fogo a quem entra ou termina o turno a até 3 m dele (resistência de Destreza para metade ao surgir) · +1d8 por espaço acima do 4º'],
['Desintegrar','Disintegrate','6º nível · ação · alcance 18 m · resistência de Destreza: 10d6+40 de dano de força; se reduzir a 0 PV, o alvo vira pó · +3d6 por espaço acima do 6º'],
['Desejo','Wish','9º nível · ação · você · duplica qualquer magia de até 8º nível sem componentes nem custo, ou produz um efeito maior a critério do mestre (com risco de nunca mais poder conjurar Desejo e estresse ao conjurar outras magias)'],
['Raio Místico','Eldritch Blast','truque de bruxo · ação · alcance 36 m · ataque de magia à distância: 1d10 de dano de força por raio; raios extras no 5º, 11º e 17º nível, cada um com sua jogada e alvo à escolha'],
['Danação','Hex','1º nível · ação bônus · alcance 27 m · concentração até 1 hora · o alvo sofre +1d6 de dano necrótico dos seus ataques e tem desvantagem em testes de um atributo escolhido; se ele cair a 0 PV, pode mover a maldição com ação bônus'],
['Luz','Light','truque · ação · toque num objeto · 1 hora · luz plena em 6 m e penumbra por mais 6 m; objeto segurado por criatura hostil exige resistência de Destreza'],
['Mão Mágica','Mage Hand','truque · ação · alcance 9 m · 1 minuto · mão espectral que manipula objetos, abre portas/recipientes destrancados e carrega até 5 kg, movida com ação de Magia'],
['Prestidigitação','Prestidigitation','truque · ação · alcance 3 m · até 1 hora · truques sensoriais menores: faísca, odor, som, limpar/sujar, esfriar/aquecer ou criar um enfeite/ ilusão pequena (até três efeitos ativos)'],
['Orientação','Guidance','truque · ação · toque · concentração até 1 minuto · escolha uma perícia: o alvo soma 1d4 em todos os testes dessa perícia enquanto durar'],
['Chama Sagrada','Sacred Flame','truque · ação · alcance 18 m · resistência de Destreza: 1d8 de dano radiante, sem benefício de cobertura para o alvo · sobe para 2d8/3d8/4d8 nos níveis 5/11/17'],
['Espada Flamejante','Flame Blade','2º nível · ação bônus · você · concentração até 10 minutos · lâmina de fogo: ataque de magia corpo a corpo causa 3d6 de fogo · +1d6 por espaço acima do 2º'],
['Armadura de Agathys','Armor of Agathys','1º nível · ação bônus · você · 1 hora · 5 PV temporários; enquanto tiver esses PV, quem te acerta corpo a corpo sofre 5 de dano de frio · +5 PV e +5 de dano por espaço acima do 1º'],
['Palavra Curativa','Healing Word','1º nível · ação bônus · alcance 18 m · restaura 2d4 + modificador de conjuração em PV de uma criatura visível · +2d4 por espaço acima do 1º'],
['Restauração Menor','Lesser Restoration','2º nível · ação bônus · toque · encerra uma condição no alvo: Cego, Surdo, Paralisado ou Envenenado'],
['Proteção contra o Mal e o Bem','Protection from Evil and Good','1º nível · ação · toque · concentração até 10 minutos · aberrações, celestiais, elementais, feéricos, ínferos e mortos-vivos têm desvantagem em ataques contra o alvo e não podem possuí-lo, enfeitiçá-lo ou amedrontá-lo'],
['Escudo da Fé','Shield of Faith','1º nível · ação bônus · alcance 18 m · concentração até 10 minutos · +2 na CA do alvo']]
 .forEach(([pt,en,s])=>add('Magia',pt,en,'spells',s||'Magia do D&D 2024.'));
[['Espada Longa','Longsword','arma marcial corpo a corpo · 1d8 cortante (versátil 1d10) · maestria Aborrecer (acerto impõe desvantagem no próximo ataque do alvo) · 15 PO, 1,5 kg'],
['Arco Longo','Longbow','arma marcial à distância · 1d8 perfurante · munição 45/180 m, pesada, duas mãos · maestria Lento · 50 PO, 1 kg'],
['Armadura de Placas','Plate Armor','armadura pesada · CA 18 (sem bônus de Destreza) · exige Força 15 (senão deslocamento −3 m) · desvantagem em Furtividade · 1.500 PO, 32,5 kg'],
['Escudo','Shield','+2 na CA enquanto empunhado (ação de Utilizar para vestir/remover) · 10 PO, 3 kg'],
['Poção de Cura','Potion of Healing','item comum · ação bônus para beber ou ação para administrar a outra criatura · restaura 2d4+2 PV · 50 PO'],
['Manto de Proteção','Cloak of Protection','item mágico incomum (sintonia) · +1 na CA e em todos os testes de resistência'],
['Anel de Proteção','Ring of Protection','item mágico raro (sintonia) · +1 na CA e em todos os testes de resistência'],
['Botas Aladas','Winged Boots','item mágico incomum (sintonia) · voo igual ao seu deslocamento por até 4 horas por dia, gastas em blocos de 1 minuto; recarrega 2 horas por 12 horas sem uso'],
['Bolsa de Carga','Bag of Holding','item mágico incomum · espaço extradimensional: guarda até 250 kg / 1,8 m³ pesando só 7,5 kg; virar do avesso despeja tudo; rasgar ou colocar outro espaço extradimensional dentro destrói o conteúdo'],
['Espada Flamejante (item)','Flame Tongue','item mágico raro (sintonia) · ação bônus para acender/apagar a lâmina: +2d6 de dano de fogo nos acertos e luz plena em 12 m (penumbra por mais 12 m)']]
 .forEach(([pt,en,s])=>add('Item',pt,en,'items',s + '.'));
[['Goblin','Goblin','humanoide Pequeno · ND 1/4 · fuga ágil (Desengajar/Esconder na ação bônus) e arco curto/cimitarra'],
['Dragão Vermelho Adulto','Adult Red Dragon','dragão Enorme · ND 17 · sopro de fogo em cone, presença amedrontadora e ações lendárias'],
['Beholder','Beholder','aberração Grande · ND 13 · cone antimagia e dez raios oculares com efeitos variados (morte, desintegração, petrificação etc.)'],
['Lich','Lich','morto-vivo Médio · ND 21 · conjurador de alto nível que renasce no filactério se for destruído'],
['Vampiro','Vampire','morto-vivo Médio · ND 13 · regeneração, dreno de vida, forma de névoa/morcego e fraquezas clássicas (sol, água corrente, estaca)'],
['Tarrasque','Tarrasque','monstruosidade Gargantuesca · ND 30 · carapaça que reflete magias de alvo único e ataques devastadores com engolir'],
['Esqueleto','Skeleton','morto-vivo Médio · ND 1/4 · imune a veneno e exaustão, vulnerável a dano de concussão'],
['Zumbi','Zombie','morto-vivo Médio · ND 1/4 · Fortitude Morta-Viva: pode ficar com 1 PV em vez de cair (exceto com crítico ou dano radiante)'],
['Ogro','Ogre','gigante Grande · ND 2 · força bruta com clava grande e azagaias'],
['Mímico','Mimic','monstruosidade Média · ND 2 · forma de objeto, adesivo ao toque e mordida/pseudópode']] .forEach(([pt,en,s])=>add('Monstro',pt,en,'bestiary','Criatura do Manual dos Monstros 2024: ' + s + '.'));
const CLASSES = ['Artífice','Bárbaro','Bardo','Bruxo','Clérigo','Druida','Feiticeiro','Guerreiro','Ladino','Mago','Monge','Paladino','Patrulheiro'];
const SUBCLASSES = { 'Paladino':['Devoção','Glória','Vingança','Anciões','Juramento do Alvorecer'], 'Guerreiro':['Campeão','Mestre de Batalha','Cavaleiro Místico','Guerreiro Psíquico'], 'Mago':['Abjuração','Adivinhação','Evocação','Ilusão'], 'Clérigo':['Vida','Luz','Enganação','Guerra'], 'Ladino':['Assassino','Ladrão','Trapaceiro Arcano','Faca da Alma'], 'Bárbaro':['Berserker','Coração Selvagem','Árvore do Mundo','Fanático'], 'Bardo':['Dança','Conhecimento','Glamour','Valor'], 'Bruxo':['Arquifada','Celestial','Ínfero','Grande Antigo'], 'Druida':['Lua','Terra','Estrelas','Mar'], 'Feiticeiro':['Dracônico','Magia Selvagem','Aberrante','Relógio'], 'Monge':['Mão Aberta','Sombras','Elementos','Misericórdia'], 'Patrulheiro':['Caçador','Mestre das Feras','Andarilho Feérico','Perseguidor Sombrio'], 'Artífice':['Alquimista','Armeiro','Artilheiro','Ferreiro de Batalha'] };
const SPECIES = ['Humano','Elfo','Anão','Halfling','Gnomo','Meio-Orc','Tiefling','Draconato','Aasimar','Golias'];
const BACKGROUNDS = ['Acólito','Artesão','Artista','Camponês','Charlatão','Criminoso','Eremita','Escriba','Guarda','Guia','Marinheiro','Mercador','Nobre','Sábio','Soldado','Viajante'];
const SKILLS = [['Acrobacia','dex'],['Arcanismo','int'],['Atletismo','str'],['Atuação','cha'],['Enganação','cha'],['Furtividade','dex'],['História','int'],['Intimidação','cha'],['Intuição','wis'],['Investigação','int'],['Lidar com Animais','wis'],['Medicina','wis'],['Natureza','int'],['Percepção','wis'],['Persuasão','cha'],['Prestidigitação','dex'],['Religião','int'],['Sobrevivência','wis']];
const ABILITIES = [['str','Força'],['dex','Destreza'],['con','Constituição'],['int','Inteligência'],['wis','Sabedoria'],['cha','Carisma']];

// Subclasses D&D 2024 agrupadas por classe: [classe PT, nome PT, nome EN, resumo próprio]
const SUBCLASS_INFO = [
 ['Artífice','Alquimista','Alchemist','elixires experimentais e cura/ácido com suprimentos de alquimista'],
 ['Artífice','Armeiro','Armorer','armadura arcana que vira arma e defesa, modelo Guardião ou Infiltrador'],
 ['Artífice','Artilheiro','Artillerist','canhão místico que atira, protege ou empurra inimigos'],
 ['Artífice','Ferreiro de Batalha','Battle Smith','companheiro de aço que luta ao seu lado e infusões de combate'],
 ['Bárbaro','Berserker','Path of the Berserker','fúria frenética com ataques extras e presença intimidadora'],
 ['Bárbaro','Coração Selvagem','Path of the Wild Heart','espíritos animais que mudam os dons da fúria'],
 ['Bárbaro','Árvore do Mundo','Path of the World Tree','raízes e galhos cósmicos que prendem, protegem e teleportam'],
 ['Bárbaro','Fanático','Path of the Zealot','fúria divina, dano radiante/necrótico e difícil de manter morto'],
 ['Bardo','Dança','College of Dance','graça marcial: CA sem armadura, golpes desarmados e passos inspiradores'],
 ['Bardo','Conhecimento','College of Lore','perícias extras, palavras cortantes e segredos mágicos de outras listas'],
 ['Bardo','Glamour','College of Glamour','encanto feérico que inspira, protege e comanda a plateia'],
 ['Bardo','Valor','College of Valor','bardo de guerra com armas, armadura média e inspiração de combate'],
 ['Bruxo','Arquifada','Archfey Patron','pacto feérico de passo nebuloso, encanto e ilusão'],
 ['Bruxo','Celestial','Celestial Patron','luz curativa e dano radiante a serviço de um ser celestial'],
 ['Bruxo','Ínfero','Fiend Patron','fogo infernal, sorte sombria e PV temporários ao derrubar inimigos'],
 ['Bruxo','Grande Antigo','Great Old One Patron','telepatia, truques psíquicos e horror cósmico'],
 ['Clérigo','Vida','Life Domain','o curandeiro supremo: curas ampliadas e preservação da vida'],
 ['Clérigo','Luz','Light Domain','fogo e clarão que cega inimigos e queima mortos-vivos'],
 ['Clérigo','Enganação','Trickery Domain','ilusões, duplicata e truques de um deus trapaceiro'],
 ['Clérigo','Guerra','War Domain','fé em batalha: ataques guiados e armas abençoadas'],
 ['Druida','Lua','Circle of the Moon','forma selvagem de combate, virando feras poderosas'],
 ['Druida','Terra','Circle of the Land','magia ligada ao terreno e recuperação de espaços'],
 ['Druida','Estrelas','Circle of the Stars','constelações que guiam cura, dano e concentração'],
 ['Druida','Mar','Circle of the Sea','maré e tempestade: aura de dano e voo sobre as ondas'],
 ['Feiticeiro','Dracônico','Draconic Sorcery','sangue de dragão: escamas, afinidade elemental e asas'],
 ['Feiticeiro','Magia Selvagem','Wild Magic Sorcery','surto de magia caótica e sorte que dobra o destino'],
 ['Feiticeiro','Aberrante','Aberrant Sorcery','mente alienígena, telepatia e magias psíquicas'],
 ['Feiticeiro','Relógio','Clockwork Sorcery','ordem mecânica que anula vantagem/desvantagem e protege aliados'],
 ['Guerreiro','Campeão','Champion','críticos mais frequentes e atletismo heroico'],
 ['Guerreiro','Mestre de Batalha','Battle Master','manobras e dados de superioridade para controlar o campo'],
 ['Guerreiro','Cavaleiro Místico','Eldritch Knight','magia de mago misturada a armas vinculadas'],
 ['Guerreiro','Guerreiro Psíquico','Psi Warrior','poder psiônico que protege, empurra e fortalece golpes'],
 ['Ladino','Assassino','Assassin','venenos, disfarces e golpe mortal em alvos desprevenidos'],
 ['Ladino','Ladrão','Thief','mãos rápidas, escalada ágil e uso de itens mágicos'],
 ['Ladino','Trapaceiro Arcano','Arcane Trickster','magia de ilusão e encantamento com mão mágica furtiva'],
 ['Ladino','Faca da Alma','Soulknife','lâminas psíquicas e dados de energia mental'],
 ['Mago','Abjuração','Abjurer','escudo arcano que absorve dano e contramágica superior'],
 ['Mago','Adivinhação','Diviner','presságios que substituem resultados de dados'],
 ['Mago','Evocação','Evoker','explosões moldadas para poupar aliados e dano maximizado'],
 ['Mago','Ilusão','Illusionist','ilusões que enganam sentidos e viram reais'],
 ['Monge','Mão Aberta','Warrior of the Open Hand','técnicas de empurrar, derrubar e negar reações'],
 ['Monge','Sombras','Warrior of Shadow','trevas, teleporte entre sombras e furtividade'],
 ['Monge','Elementos','Warrior of the Elements','golpes elementais à distância e controle do campo'],
 ['Monge','Misericórdia','Warrior of Mercy','toque que cura aliados ou envenena inimigos'],
 ['Paladino','Devoção','Oath of Devotion','juramento clássico de honra, arma sagrada e aura de devoção'],
 ['Paladino','Glória','Oath of Glory','herói lendário de feitos atléticos e presença inspiradora'],
 ['Paladino','Vingança','Oath of Vengeance','caçador implacável de um alvo marcado pelo voto de inimizade'],
 ['Paladino','Anciões','Oath of the Ancients','guardião da luz e da natureza contra as trevas'],
 ['Paladino','Juramento do Alvorecer','Juramento do Alvorecer','juramento da mesa: Luz do Amanhã, Clarão da Aurora e Julgamento do Sol Nascente; sempre preparadas Luz, Fogo das Fadas, Mãos Flamejantes e Escudo da Fé'],
 ['Patrulheiro','Caçador','Hunter','presas e táticas contra hordas ou monstros enormes'],
 ['Patrulheiro','Mestre das Feras','Beast Master','companheiro primal que luta e age com você'],
 ['Patrulheiro','Andarilho Feérico','Fey Wanderer','encanto feérico, dano psíquico e passo entre mundos'],
 ['Patrulheiro','Perseguidor Sombrio','Gloom Stalker','caçador das trevas invisível no escuro'],
];
const SUBCLASS_LEVELS = { 'Artífice':'3º, 5º, 9º e 15º', 'Bárbaro':'3º, 6º, 10º e 14º', 'Bardo':'3º, 6º e 14º', 'Bruxo':'3º, 6º, 10º e 14º', 'Clérigo':'3º, 6º e 17º', 'Druida':'3º, 6º, 10º e 14º', 'Feiticeiro':'3º, 6º, 14º e 18º', 'Guerreiro':'3º, 7º, 10º, 15º e 18º', 'Ladino':'3º, 9º, 13º e 17º', 'Mago':'3º, 6º, 10º e 14º', 'Monge':'3º, 6º, 11º e 17º', 'Paladino':'3º, 7º, 15º e 20º', 'Patrulheiro':'3º, 7º, 11º e 15º' };
SUBCLASS_INFO.forEach(([cls,pt,en,s])=>add('Subclasse',pt,en,'classes','Subclasse de ' + cls + ' (escolhida no 3º nível; características nos níveis ' + (SUBCLASS_LEVELS[cls] || '3º') + '): ' + s + '.', { parent: cls }));
