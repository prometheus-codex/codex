# CODEX — site próprio de fichas de D&D 2024 e Tormenta 20

Aplicativo web independente (fora do Muse): conta com **login livre escolhido
pela pessoa + senha, sem pedir email** (letras, números, ponto, hífen ou
underline), até 5 personagens por conta, campanhas com feed de rolagens,
fichas roláveis, criação guiada com as 13 classes, espécies e antecedentes,
subir de nível, biblioteca buscável PT/EN com
link ao 5etools e importação de PDF com prévia editável.

**Divisão de sistema ao entrar:** logo após o login, a primeira tela
pergunta o sistema — **🐉 D&D 2024** (o site de sempre) ou
**⚔️ Tormenta 20**. No modo Tormenta 20, no mesmo padrão do D&D:
fichas próprias separadas (atributos que já são o modificador, PV/PM
pela classe, Defesa, CD, limite de PM por uso, PV temporário,
condições/resistências, carga, perícias, ataques, poderes, magias com
aprimoramentos selecionáveis gastando PM e itens), **criação guiada**
(raça/classe/origem de todos os livros, com busca sem acento e
filtro por livro, traços e poderes de classe aplicados, compra
de pontos, perícias, poderes/magias, revisão; bônus racial fixo aplicado ao criar e qualquer impedimento aparece em aviso na tela, nunca trava em silêncio), **biblioteca explicada**
(`public/t20-data.js`: catálogo completo dos livros da mesa — 62 raças
(17 do Livro Básico, 40 de Ameaças de Arton com os 12 Moreau e as
duas Nagah, 5 de Heróis de Arton), 17 classes (14 básicas + Frade de
Deuses de Arton + Treinador e Ginete de Heróis de Arton) com poderes
por nível, 65 origens (35 básicas + 30 de Heróis de Arton), 91 poderes, 97 magias por círculo com aprimoramentos,
75 itens, 55 ameaças com ficha pronta, 21 deuses e 28 regras —
resumos próprios explicando como funciona, sem texto de livro;
Tormenta/Tormenta20 são marcas da Jambô Editora, ferramenta de fã sem
vínculo oficial), **🛡️ Escudo do mestre T20** (notas/NPCs secretos,
iniciativa, revelar filtrado, rolagens secretas, dano/cura/PM no
grupo; mesma senha/token do Escudo D&D, ADM livre discreto) e
**🧪 Oficina/comunidade T20** (homebrew de raça/classe/origem/poder/
magia/item/monstro, limite 10/categoria, publicar opt-in, busca,
cópia com crédito e usar na ficha). Ameaça da biblioteca entra no
Escudo com um toque. Conta, **campanhas, mapa e chat são
compartilhados**: abrir campanha entra no mapa/gaveta de sempre, a
rolagem/conjuração cai no feed da campanha escolhida na ficha, e sair
volta pro Tormenta 20. Trocar de sistema: engrenagem ⚙️ → “Trocar de
sistema”. Limite de 5 fichas T20 por conta (ADM sem limite).
Limites honestos: estatísticas de ameaças são plausíveis por ND e
ajustáveis (não transcrição de bestiário); raças de suplemento e
detalhes finos devem ser conferidos no livro da mesa.

**Temas prontos** (botão **⚙️ Configurações** no topo, ou **⚙️ Tema** na
gaveta da campanha): **📄 papel/documento**, **📜 pergaminho antigo**,
**💥 comic** (o visual HQ atual) e **🌌 digital futurista** (escuro, com
neon e brilho). A troca vale pro site/app inteiro — ficha, biblioteca,
mapa (inclusive fundo/grade/rótulos do canvas), campanha e gaveta,
bandeja de dados, histórico/chat e pop-ups — sem mudar tamanho nem
posição de nada. A escolha fica salva no aparelho e, logado, também
ligada à conta naquele aparelho (reaplicada ao logar; imprimir continua
documento limpo em qualquer tema).

Entrar numa campanha abre **direto no mapa em tela cheia e limpa**.
Tudo da sala (personagens ligados, anotações privada/em conjunto,
World Building, login/Escudo do mestre ou revelado, fichas do grupo,
Mesa viva com música/loja/sessão, apresentar imagem e feed/chat) mora
numa **gaveta lateral recolhível**: fechada, só fica uma abinha na
parede esquerda pra puxar com clique ou arrasto; aberta, ela para
antes do dock do mapa, da bandeja de dados e do histórico/chat, com
atalhos no topo pra cada seção. Voltar do mapa (botão ou Esc) sai da
campanha; Esc com a gaveta aberta só recolhe a gaveta.

Cada campanha tem **canais de mapa estilo Owlbear Rodeo**:
várias cenas por campanha (criar, renomear, apagar), cada canal com seu
próprio mapa — imagem, grade ajustável, tokens arrastáveis com PV, névoa do
mestre, desenho, medição em quadrados/metros, ponteiro e notas — em tela
cheia, pensado para o celular. O mestre troca de canal e o grupo segue o
canal ativo (jogador pode olhar outro canal e voltar com "Seguir mestre").
O mestre compartilha o **código da campanha** e os jogadores entram com ele
para ver o mesmo mapa e feed; a sincronização é por polling leve (sem
websocket). A imagem de cada canal é **hospedada no servidor** (tabela
`codex_images` no Postgres, criada automaticamente; sem banco, pasta
`codex-images/` ao lado do `data.json`), servida por `/api/map-image/:id`
com cache forte (ETag + immutable) — o polling nunca carrega base64. O
upload continua comprimido no aparelho antes de enviar (máx. 2048px,
WebP/JPEG), para não pesar no plano grátis. O botão **🖼 Imagem** na barra
do mapa (só o mestre) importa a imagem do aparelho direto para o canal
aberto; também dá para trocar/remover pelo painel Grade.

**Gerador de mapa com IA** (botão ✨ Mapa IA, só o mestre): descrição em
português + estilos prontos (masmorra, floresta, taverna, cidade, caverna,
navio, neve, deserto) geram uma prévia vista de cima com grade sutil, sem
personagens/texto; "Usar como mapa deste canal" aplica no canal. Sem chave,
usa o Pollinations Classic gratuito (limites do serviço: ~1 imagem a cada
45s por IP, saída até ~940px no maior lado, marca d'água pequena). Com
`POLLINATIONS_API_KEY` no ambiente, usa a API nova do Pollinations em
1536×1024. A chave fica só no servidor, nunca vai ao navegador.

## Rodar localmente

```bash
npm install
npm start
# abra http://localhost:3000
```

Sem `DATABASE_URL`, os dados ficam em `data.json` na pasta do projeto.

## Publicar de graça no Render (passo a passo)

1. Crie uma conta grátis em https://github.com (se ainda não tiver).
2. No GitHub, crie um repositório novo (ex.: `codex-rpg`) e suba os arquivos
   desta pasta (botão "uploading an existing file" aceita arrastar tudo,
   menos `node_modules` e `data.json`).
3. Crie uma conta grátis em https://render.com entrando com o GitHub.
4. No Render: **New → Web Service**, escolha o repositório `codex-rpg`.
   - Runtime: Node · Build Command: `npm install` · Start Command: `npm start`
   - Instance Type: **Free**
5. Em **Environment Variables**, adicione:
   - `ADMIN_USERNAME` = `Prometheus` (opcional; é o padrão)
   - `DATABASE_URL` = endereço do banco Postgres (veja abaixo)
6. Clique em **Create Web Service** e espere o deploy. O link fica algo como
   `https://codex-rpg.onrender.com` — esse é o seu site, na sua conta.
7. Abra o site e **cadastre-se com o login `Prometheus`** (ou o de
   `ADMIN_USERNAME`): se ainda não existe nenhum admin, essa conta nasce
   admin, com a senha que você escolher no cadastro. Faça isso antes de
   divulgar o link. Não precisa de `ADMIN_PASSWORD`.
8. Domínio próprio (opcional, ~R$40/ano): compre em registro.br ou similar e
   aponte em Render → Settings → Custom Domains.

## Banco de dados (importante)

O plano gratuito do Render tem **disco efêmero**: arquivos somem a cada deploy
ou reinício. Por isso, sem `DATABASE_URL`, contas e fichas seriam perdidas.

Solução gratuita: crie um Postgres grátis no **Neon** (https://neon.tech,
plano free permanente) ou no próprio Render (Postgres free expira em 30 dias).
Copie a connection string e cole em `DATABASE_URL` no Render. O CODEX cria a
tabela sozinho na primeira execução.

Observações do plano free do Render: o site "dorme" após ~15 min sem acesso e
demora ~30–60s para acordar na primeira visita. Para uso de mesa, abrir o link
alguns minutos antes da sessão resolve.

## Variáveis de ambiente

| Variável | Para quê |
|---|---|
| `PORT` | Porta (o Render define sozinho) |
| `ADMIN_USERNAME` | Login da conta admin (padrão: Prometheus) |
| `DATABASE_URL` | Postgres (recomendado em produção) |
| `DATA_FILE` | Caminho do JSON local (só sem DATABASE_URL) |
| `POLLINATIONS_API_KEY` | Opcional: chave do Pollinations p/ gerar mapa IA maior (1536×1024); sem ela, usa o Classic grátis |
| `POLLINATIONS_MODEL` | Opcional: modelo da API nova (padrão `flux`) |
| `MAP_AI_URL` | Opcional: rota própria de geração de imagem (GET `?prompt=&width=&height=` devolve a imagem) |
| `DISCORD_CLIENT_ID` | Opcional: Application ID do app do Discord (vincular perfil) |
| `DISCORD_CLIENT_SECRET` | Opcional: Client Secret do mesmo app (segredo, só no ambiente) |
| `DISCORD_REDIRECT_URI` | Opcional: URI de retorno do OAuth; padrão `<origem do site>/api/discord/callback` |
| `TURN_URL` | Opcional: servidor TURN da chamada de voz/vídeo (ex.: `turn:host:3478`); sem ele, só STUN público |
| `TURN_USERNAME` / `TURN_CREDENTIAL` | Opcional: credenciais do TURN (só no ambiente) |

A conta admin (primeiro cadastro com o login de `ADMIN_USERNAME`, enquanto
não houver nenhum admin) tem personagens ilimitados e o painel discreto de controle do
próximo d20 (exato ou mínimo, vale uma rolagem, não aparece no feed).

A conta admin também tem a **aba 👑 ADM** (só ela vê o botão e só ela
recebe os dados do servidor): cada conta criada é uma **pasta fechada**
(nome, luzinha de presença e contagem de fichas/campanhas); clicar abre
a pasta e mostra os personagens e as campanhas daquela conta, com
acompanhamento de qualquer ficha em só leitura (a própria abre
editável, como sempre) e botões pra entrar nas campanhas dela. Pasta
aberta continua aberta com presença ao vivo, busca e atualização da
lista (estado guardado na sessão); buscar por personagem/classe abre a
pasta correspondente sozinha. Tem também "Abrir todas"/"Fechar todas". Cada usuário tem
**sinal de presença** (só o ADM vê): luzinha verde = dentro do site
agora, cinza = offline com "visto há X". O cliente logado manda
heartbeat leve a cada ~8s com a aba aberta/visível (fechar/esconder
avisa e a luz apaga em ~9s; sem aviso, apaga em ~25s) e o servidor
guarda o último sinal de cada conta (`lastSeenAt`, gravado no máximo
1x/min). A aba ADM recebe quem entrou/saiu na hora por SSE
(`/api/admin/presence/stream`, com retrato leve de reserva em
`/api/admin/presence`): só a luzinha muda no lugar, sem recarregar a
página, sem redesenhar a lista e sem notificação. Presença acesa não
segura o Escudo do mestre: ele só renova com interação de verdade e
tranca após 1h sem mexer.

Dentro de cada campanha, o mestre acompanha as **fichas do grupo**
(personagens ligados, só leitura, PV/estado atualizados) na sala da
campanha e no Escudo do mestre — quem edita continua sendo o dono de
cada ficha. A visão que o mestre recebe é filtrada no servidor
(whitelist): sem `ownerId`, sem marca de admin e sem qualquer sinal do
painel discreto — na vista do mestre, a ficha do admin é uma ficha
comum, e o feed/histórico das rolagens também não carrega marca
nenhuma do controle.

## Limitações honestas

- **Importação de PDF**: lê campos de ficha preenchível e texto embutido sem
  biblioteca externa. PDF escaneado (imagem) não tem texto — o site avisa e
  oferece preenchimento manual. Sempre confira a prévia antes de salvar.
- **Biblioteca**: ~2.016 entradas buscáveis PT/EN (13 classes, 52 subclasses,
  37 espécies/linhagens, 16 antecedentes, 75 talentos, 391 magias separadas
  por nível e escola com filtro dos dois, 767 itens, 503 monstros, 162 regras),
  com resumo curto próprio, botão "+ ficha" e link direto ao 5etools. Cada magia
  mostra o detalhe completo (`public/spell-details.js`): conjuração, alcance,
  componentes, duração, resistência/ataque, dano/cura, condição, área e escala
  com espaço maior — na biblioteca, na criação guiada, no avanço de nível e na
  ficha. O nome da magia aparece em português e inglês lado a lado
  ("Bola de Fogo · Fireball") nesses quatro lugares, e a busca aceita os dois
  idiomas. Os dados
  grandes ficam em `public/libdata-*.js`, carregados sob demanda ao abrir a
  aba Biblioteca. Texto completo de livros protegidos não é copiado; fora do
  SRD 5.2 (licença CC) entra só nome traduzido + resumo + link. As **classes
  abrem para leitura completa** (`public/class-details.js`): visão geral, dado
  de vida, atributo principal, resistências, armaduras/armas/ferramentas,
  perícias, equipamento inicial, multiclasse, conjuração, tabela de progressão
  1–20 (proficiência, características, recursos, escala, truques, preparadas e
  espaços), habilidades nível a nível, catálogos de escolha (estilos de luta,
  ordens, invocações, metamagia, manobras) e as 52 subclasses com magias
  sempre preparadas e todas as habilidades por nível — resumos próprios
  completos em português, com números e efeitos, sem copiar texto do
  5etools/livros. A busca da biblioteca também encontra nomes de habilidades
  de classe e subclasse.
- Sessões e dados ficam num único registro JSON no Postgres — ótimo para um
  grupo de RPG; não é arquitetura para milhares de usuários simultâneos.

## Automação, criação guiada e janela da ficha

- **Motor de regras** (`public/rules.js`): classes (dado de vida, resistências, perícias, conjuração, recursos), espécies com linhagens, antecedentes 2024 (atributos, talento de origem, perícias, equipamento), armas com maestria e armaduras. Resumos próprios, sem texto protegido.
- **Ficha automática**: modificadores, proficiência, CA por armadura/escudo/Destreza (com teto), PV máximo pela fórmula (opcional), iniciativa, passivas, CD/ataque de magia, espaços (inclui meio-conjuradores e Pacto), recursos de classe, ataques de armas equipadas recalculados, condições com vantagem/desvantagem, concentração, exaustão, testes de morte, descanso curto gastando dados de vida e longo completo, subir de nível guiado: características do nível entram sozinhas e cada escolha da classe vira tela com descrição — subclasse no 3º (com manobras do Mestre de Batalha), talento ou Aumento de Atributo (+2/+1+1) nos níveis de talento (dádiva épica no 19º), estilo de luta, ordem divina/primal, invocações, metamagia, especialização, maestria em armas e magias/truques novos.
- Fichas antigas continuam manuais até o jogador ligar "Automatizar CA/PV" — números existentes não mudam sozinhos.
- **Criação guiada**: assistente em 10 passos (espécie/linhagem com descrição detalhada do que cada raça faz — tamanho, deslocamento, visão no escuro, traços e linhagem —, antecedente, classe/subclasse com descrição, características e escolhas da classe até o nível escolhido, atributos padrão/compra/rolar/manual, perícias/expertise, magias com busca, equipamento item a item, identidade com retrato e gerador de nome, revisão) com prévia ao vivo. **Homebrews da Oficina entram na criação guiada**: os do próprio usuário e os compartilhados com ele via campanha aparecem como opções 🧪 de raça/espécie, classe, magia (contando nos limites de truques/preparadas), item (inventário) e talento (origem extra e escolhas de nível), aplicando na ficha igual ao **＋ ficha** — espécie com bloco/tamanho/deslocamento/visão/traços, classe com dado de vida/conjuração/atributo valendo pra PV, espaços e ataque de magia.
- **Janela flutuante**: a ficha abre como janela arrastável e redimensionável (tela cheia no celular), minimiza para uma caixinha com nome/PV/CA que também arrasta e reabre ao clicar; várias fichas minimizadas ao mesmo tempo; posição lembrada na sessão. No celular o nome do personagem fica em linha própria (horizontal, sem quebrar letra por letra), as ações da ficha quebram embaixo dele, as grades viram 2 colunas. A bandeja de dados é baixa e organizada em grade de linhas fixas: resultado + rótulo/conta da última rolagem em linha horizontal truncada com reticências (nunca coluna vertical letra por letra), modos Normal/Vantagem/Desvantagem, campo livre + Rolar e macros numa linha baixa só (rola pro lado se forem muitas); no celular são quatro linhas baixas, mantendo o resultado legível e os botões principais tocáveis. As caixas principais da ficha (CA, PV, iniciativa, proficiência, deslocamento e magia), atributos, recursos e espaços são compactos e dinâmicos: largura e altura acompanham o texto e os controles de cada caixa, sem esticar até a altura da vizinha nem deixar espaço em branco sobrando.
- **Proporção/recorte de imagem** (`public/image-ratio.js`): todo envio de imagem (retrato de ficha/NPC e criação guiada, imagem de monstro no bestiário/token, fundo do mapa, World Building, apresentar pra mesa e handout) abre um ajustador no aparelho antes de subir — proporção **original, quadrada 1:1, retrato 3:4, paisagem 16:9 ou mapa 3:2** (padrão conforme o destino: retrato/monstro 1:1, mapa 3:2, cena/tópico/handout original), arrastar pra enquadrar e zoom; o excesso é cortado no canvas, **sem distorcer**, e já sai comprimido (WebP/JPEG, teto de tamanho do mapa mantido). Cancelar/Esc não envia nada.
- **Retrato do personagem**: enviar/trocar/remover foto a qualquer momento, na lista de personagens ou na própria ficha (botão 📷). A imagem passa pelo ajustador de proporção (padrão quadrado até 512px, WebP/JPEG) e é hospedada no servidor na mesma tabela/pasta das imagens de mapa (`/api/image/:id`, cache forte); a ficha guarda só o `portraitId`. Retratos antigos em base64 migram sozinhos na inicialização. O retrato aparece na lista, na ficha-janela e na caixinha minimizada (sem foto, mostra a inicial do nome).

## Escudo do mestre

A aba **Campanhas mostra só as pastas** (cada campanha fechada como uma
pasta); **Nova campanha** e **Novo personagem** abrem telas próprias,
separadas das listas. Entrar numa pasta abre direto o mapa, com a
sala recolhida na gaveta lateral (personagens ligados, feed, revelado)
e, pro dono/admin, o
**login do mestre**: colocar a senha libera os arquivos dele
(anotações, preparos, NPCs, bestiário e o Escudo do mestre).
Na sala também fica a **📝 aba de Anotações** pra todo mundo da
campanha: **anotação privada** (cada um só vê/edita a sua — nem outro
jogador, nem o mestre, nem o ADM recebe a privada de outra pessoa do
servidor) e **anotação em conjunto** (todos veem/editam, com autor e
horário da última edição, atualizando sozinha com a sala aberta).
O escudo é protegido pela **senha de mestre que o mestre define já na
criação da campanha** (a tela de nova campanha explica que o login de
mestre é o usuário dele no site e pede a senha, com confirmação; pode
ser a mesma senha do login no site ou outra, e dá pra trocar/remover
depois nas configurações do escudo — hash scrypt no servidor; abrir
pede a senha e o desbloqueio fica aberto enquanto o mestre estiver usando o site — qualquer atividade renova, e só tranca após 1 hora sem mexer em nada; polls automáticos de aba parada não contam).
Campanhas antigas sem senha continuam abrindo e podem definir uma nas
configurações. Dentro: notas
secretas em tópicos, a **📁 Pasta de fichas de NPC**, rolagens
secretas do mestre e atalhos no grupo ligado (dano/cura em grupo
respeitando PV temporário e avisando concentração, condição em massa).

**Pasta de fichas de NPC**: o mestre monta NPC de dois jeitos —
**ficha completa** (a mesma ficha de jogador, pela criação guiada ou
do zero: atributos, perícias, magias, talentos, retrato, descanso,
subida de nível e rolagens secretas) ou **ficha simplificada** (cartão
rápido com PV, CA, ataque/dano, iniciativa, notas secretas + descrição
pública, rolagem rápida secreta e revelação seletiva pros jogadores).
As fichas moram **dentro da campanha**, só o mestre vê/edita, **sem
limite de quantidade e sem contar no limite de 5 personagens da conta**
(a completa não entra na lista de personagens do mestre). Da pasta, o
mestre abre/edita a ficha, coloca **token no mapa** (com o retrato, se
tiver; tocar no token abre a ficha completa só pra ele) e manda pra
**iniciativa** como os monstros — inclusive no montar/encontro, onde
NPCs vivos entram rolados pelo servidor como participantes secretos.

**Iniciativa e encontro**: espaços livres/NPC/personagem na iniciativa,
reordenar arrastando ou com ↑↓, total editável; ao avançar o turno a
lista gira (quem já foi muda de posição com o próximo e vai pro fim,
mantendo a rodada). **📣 Postar iniciativa** publica a ordem pros
jogadores no feed e na vista revelada (participante secreto vira
“criatura oculta”). **⚔ Iniciar encontro** pede teste de iniciativa de
cada personagem ligado: o jogador recebe aviso na tela e rola com um
toque, o resultado entra ordenado no escudo e no feed; o mestre pode
rolar pelos que faltam ou já iniciar rolando por todos. NPCs vivos
entram rolados pelo servidor.

**Bestiário e Biblioteca — monstros por nível de poder**: os 503
monstros aparecem **agrupados por faixa de ND** com cabeçalhos e
contagem (ND 0 a 1/2 ameaça leve, 1–4 comum, 5–10 séria, 11–16 maior,
17–20 lendária, 21+ mítica), ordenados pelo ND exato e pelo nome, com
**filtro por ND exato e por tipo** além da busca PT/EN — na aba
Monstros da Biblioteca e no bestiário do Escudo. No Escudo, cada
monstro tem ficha resumida (CA, PV, porte, atributos, ações com
bônus/CD/dano — só números e nomes; ficha completa pelo link do
5etools) e token pronto por tipo de criatura (ícone + cor, tamanho
pelo porte, PV na barra): **♟ Colocar no mapa** cria o token no canal
ativo, além de mandar pra iniciativa ou salvar como NPC simplificado.
Só o mestre coloca monstro no mapa.

**Imagem do monstro**: o mestre pode **enviar/trocar/remover** a imagem
de um monstro (no bestiário ou tocando no token dele no mapa). O upload
é comprimido no aparelho (quadrado 512px, como os retratos) e hospedado
no servidor por campanha; vale pra ficha do bestiário e pra **todos os
tokens daquele monstro**, inclusive os já colocados e os futuros. Sem
imagem personalizada, continua o token por tipo (ícone + cor). Só o
mestre altera (com o escudo desbloqueado); jogador só vê a imagem no
token visível.

**Mapa só do mestre**: imagem do mapa, criar/renomear/apagar canais e
preparar cenário são só do dono da campanha, garantido no servidor.
Canal novo nasce **oculto** (🔒): jogador só vê canal liberado e segue o
canal ativo que o mestre liberar; abrir canal oculto pra preparar não
arrasta o grupo, e a imagem de canal oculto não vaza pra jogador.

Segurança no servidor (`gm-server.js`): segredo só sai da API para o
dono/admin da campanha com o escudo desbloqueado. Jogador comum só
recebe `/api/gm/revealed` com o que foi publicado — NPC revelado vai
filtrado (nome, descrição pública e estado geral ileso/ferido/caído,
sem PV/CA exatos nem notas secretas) — e o pedido de iniciativa dos
próprios personagens. Rolagem secreta mora na campanha, fora da lista
pública de rolagens: não entra no feed nem no histórico sempre visível
dos jogadores. A vista **Revelado pelo mestre** atualiza sozinha a cada
5s enquanto aberta.

- Mapa: configurações em pop-up arrastável/fechável fora da faixa do histórico de rolagens; toque no token abre a ficha (própria editável, jogador só a sua e as reveladas, mestre qualquer uma incl. monstro/NPC); segurar o token abre a edição.

## World Building, apresentar imagem e campanhas na aba ADM

Na sala da campanha fica a aba **🌍 World Building**: descrições do
mundo, de deuses, de lugares e de personagens já conhecidos (categorias
Mundo, Deuses, Lugares, Personagens conhecidos e categoria livre, com
busca e filtro). O mestre cria/modifica/apaga tópicos, pode anexar uma
imagem ao tópico e deixar **oculto/rascunho** até publicar; jogador só
recebe do servidor o que foi publicado — tópico oculto não vaza, nem o
título. Segurança em `world-server.js` + rotas `/api/world` e
`/api/world-image` (só dono/admin edita).

**📣 Apresentar imagem pra mesa**: botão 📣 em toda imagem salva do
mestre — NPC simplificado (que agora também guarda imagem própria,
com envio/troca/remoção no cartão do Escudo) e ficha completa de NPC,
lugar/personagem do World Building (cartão e editor), monstro do
bestiário (miniatura e ficha), fundo/canal do mapa e prévia de mapa
IA, token, handout e ficha do grupo — além do upload livre na sala da
campanha. **Jogador também apresenta**: botão na lista de personagens,
na ficha, na sala da campanha e no token pra mostrar a imagem do
**próprio personagem ligado** à campanha (se estiver em várias,
escolhe a mesa). Aparece um **pop-up na tela de todos da campanha**,
com título/legenda (descrição pública/classe conforme a origem),
fechar e minimizar locais (não afeta os outros). Segurança no
servidor (`/api/present`; cliente confere a cada 4s): mestre só
apresenta imagem que ele pode ver; jogador só o retrato do personagem
dele ligado àquela campanha (upload arbitrário e imagem alheia/oculta
são recusados); tirar do ar é de quem enviou ou do mestre.

**Aba ADM**: além de usuários e fichas, separa **todas as campanhas
criadas no site** (`/api/admin/campaigns`, só ADM). A aba Campanhas do
ADM mostra só as dele; entrando numa campanha alheia pela aba ADM ele
lê tudo — sala, escudo (sem senha, como já era), anotação em conjunto,
World Building inclusive oculto e mapas — sem virar membro e sem
nenhuma marca, selo ou aviso pros outros. A **anotação privada** de
cada jogador continua só do dono, nem o ADM recebe.

**Chat junto das rolagens**: quem está na campanha escreve mensagens que
entram no **mesmo fluxo do histórico de rolagens**, intercaladas por
horário (muitas mensagens empurram as rolagens pra cima; a última
sempre aparece na faixa do painel). Campo de escrever no rodapé do
painel de histórico e no feed da sala, nome do personagem + usuário em
cada mensagem, e botão **Histórico completo** pra ler tudo em ordem.
Só membro/mestre da campanha lê e escreve (`POST /api/chat`; o fluxo é
`/api/rolls`, com `?limit=` até 1000 pro histórico completo).

## Leva 1 (itens 1–7)

1. **Modelos de área no mapa**: cone, esfera, cubo, linha e cilindro
   desenháveis sobre a grade (tamanho em quadrados, girar/redimensionar
   pela alça, cor e rótulo), sincronizados por ops como o resto do mapa
   (`templates` no canal, saneados em `map-server.js`; quem criou mexe/
   apaga o seu, o mestre mexe/apaga todos).
2. **Condições no token**: as 15 condições do D&D marcáveis no token,
   com ícones sob o nome no mapa (whitelist no servidor; jogador marca
   as do próprio personagem).
3. **Montador de encontro (orçamento de XP 2024)**: no Escudo, monte o
   encontro pelo grupo (níveis) e dificuldade Baixa/Moderada/Alta —
   orçamento e XP por ND calculados com as tabelas do servidor
   (`encounterTables`, recalculado ao salvar em `gm-server.js`), salve
   encontros e coloque em cena (tokens + iniciativa) com um toque.
4. **Macros de rolagem favorita**: salve nome + expressão (ex.:
   "Furtivo" · `1d20+7`) no **personagem** (campo `macros` da ficha) ou
   na **conta** (aparece pra todos os personagens), até 30 de cada,
   salvas no servidor — valem em outro aparelho. Chips na bandeja de
   dados e no rolador livre rolam com um toque pelo `postRoll` de
   sempre (rótulo = nome da macro; ficha de NPC continua secreta);
   criar/editar/apagar em **★ Macros** (ficha ou bandeja). API:
   `GET/POST /api/macros` (expressão validada no servidor).
5. **Sussurro e falar como NPC no chat**: no painel de histórico, escolha
   o destinatário (🤫 sussurro — só as duas pontas recebem, filtrado no
   servidor em `/api/chat` + `/api/rolls`, nem mestre/ADM de fora vê) ou,
   sendo mestre, **🎭 falar como NPC** com nome próprio. O campo do feed
   da sala usa a mesma seleção — placeholder e aviso embaixo dele dizem
   pra quem a mensagem vai.
6. **Imprimir/PDF + backup JSON**: **🖨 Imprimir / PDF** na ficha abre a
   vista limpa pra imprimir ou salvar em PDF pelo navegador (sem
   dependência). **⬇ JSON** baixa o backup da ficha; **⬆ Importar ficha
   (JSON)** cria personagem novo (nunca sobrescreve, respeita o limite
   de 5). Na sala, **⬇ Backup JSON** baixa a campanha: mestre/admin leva
   escudo, mapas, World Building, anotações e feed visível; jogador leva
   só o que ele vê (publicado/revelado, canais liberados, as fichas
   dele). **⬆ Importar campanha (JSON)** cria campanha nova com quem
   importou de mestre, código novo, sem membros e senha de escudo nova
   definida na importação; sussurros ficam só no arquivo (sem membros,
   não há destinatário) e imagens hospedadas vão só como referência —
   voltam se ainda existirem neste servidor e quem importa puder vê-las.
   Segurança: exportação montada por whitelist — **nunca** sai hash de
   senha (conta ou escudo), token de sessão, código de entrada nem
   anotação privada de outra pessoa; importação passa pelos mesmos
   saneamentos da criação. API: `GET /api/backup/character`,
   `POST /api/backup/character/import`, `GET /api/backup/campaign`,
   `POST /api/backup/campaign/import`.
7. **PWA instalável**: `manifest.webmanifest` (CODEX, ícones 192/512 +
   maskable + apple-touch) e service worker leve (`public/sw.js`):
   cache só de estáticos, versionado; HTML network-first e **`/api`
   nunca em cache**. Versão nova assume na hora (`skipWaiting` +
   `clients.claim`), apaga o cache velho e mostra aviso pra recarregar.
   Botão **📲 Instalar app** aparece quando o navegador oferece
   instalação (no iPhone: Compartilhar → Adicionar à Tela de Início).
   Ao publicar mudança em estático, **troque `CACHE_VERSION` no
   `sw.js`** pra todo aparelho pegar a versão nova de imediato.

## Leva 2 (itens 8–13)

Na sala da campanha, o cartão **🎵 Mesa viva** reúne os itens 8–12
(`leva2-server.js` + `public/leva2.js`; API `GET/POST /api/leva2` e
`GET /api/leva2/live`):

8. **Música/ambiente sincronizada**: o mestre escolhe um ambiente
   **gerado no aparelho** (taverna, floresta, chuva, masmorra, mistério,
   batalha, cidade, mar — WebAudio, sem arquivo protegido e sem custo)
   ou cola uma **URL direta https de áudio livre/seu**; toca pra todos
   da campanha a partir do mesmo ponto (`startedAt` no servidor).
   Volume e mudo são individuais (ficam no aparelho); o navegador pode
   pedir um toque em **Ouvir** antes de liberar o som. Mini-player
   acompanha fora da sala, inclusive sobre o mapa.
9. **Tabelas aleatórias e tesouro**: o mestre cria tabelas próprias
   (entradas com peso opcional `3 | texto`, privadas ou compartilhadas
   pra leitura), rola com um toque e pode enviar o resultado pro chat
   da mesa. **Gerador de tesouro** individual/acumulado por ND (moedas,
   gemas/objetos de arte e sugestões de item mágico por raridade),
   também enviável ao chat.
10. **Loja da campanha + inventário com peso**: o mestre monta a loja
    (nome, aberta/fechada, itens com preço em PO, peso, estoque e
    descrição); o jogador compra com o **ouro do personagem ligado** —
    o servidor confere saldo/estoque, desconta, baixa o estoque e põe
    no inventário. A ficha mostra peso por item, carga total e
    capacidade (Força × 7,5 kg), com quantidade editável.
11. **Handout pra um jogador só**: texto e/ou imagem privados — só o
    destinatário recebe (pop-up na tela dele, fechar marca como lido,
    minimizar vira chip); os outros nem ficam sabendo. Imagem enviada é
    comprimida no aparelho e hospedada no servidor, com acesso só do
    destinatário e do mestre.
12. **Agendamento de sessão com presença**: o mestre marca data/hora,
    duração, local e recado; a sala mostra a próxima sessão com
    contagem regressiva e cada um confirma **✅ Vou / 🤔 Talvez /
    ❌ Não vou** (lista visível pra mesa).
13. **Alvo no token + régua com caminho** (no mapa): ferramenta
    **🎯 Alvo** — toque num token pra marcar quem você está mirando
    (um alvo por usuário, mira colorida com o nome, todos veem;
    sincronizado por ops `target.set/clear`, alvo de token oculto não
    vaza pra jogador). A ferramenta **📏 Medir** virou régua com
    caminho: pontos (waypoints) somando os trechos, trecho em
    **terreno difícil custa o dobro**, deslocamento configurável com
    aviso quando passa, desfazer/terminar/limpar.

Backup JSON da campanha inclui a Leva 2 filtrada por quem exporta
(mestre leva tudo; jogador leva tabelas compartilhadas, loja, sessões
e só os handouts dele), e a importação saneia tudo de novo.

## Praticidade e velocidade (auditoria celular + PC)

- Servidor entrega HTML/JS/CSS e JSON grande com **gzip** e
  **ETag/304**: a abertura inicial cai de ~850 KB pra ~230 KB.
- Detalhes completos das classes (`class-details.js`, 83 KB) carregam
  sob demanda (Biblioteca, avanço de nível, criação guiada) ou com o
  aparelho ocioso após o login — não pesam na abertura.
- Biblioteca só renderiza quando aberta; listas longas usam
  `content-visibility` (só desenha o que está na tela).
- Polls de apresentação/música/mapa pausam com a aba escondida e
  conferem na hora ao voltar (menos rede e bateria).
- Abas principais fixas no topo e roláveis de lado no celular;
  alvos de toque maiores, área segura (notch/gestos) respeitada na
  bandeja, faixa de rolagens, dock do mapa e gaveta.
- Teclado (PC): **Enter** entra no login, **Ctrl/Cmd+K** busca na
  Biblioteca, **Alt+1..5** troca de aba.


## Calibração dos temas

- Título de seção ("Meus personagens", "Campanhas", ADM) ganha linha
  própria no celular, com as ações embaixo lado a lado — palavra não
  quebra mais no meio ("PERSONAGE/NS").
- Cada tema tem tamanho de título/botão conforme a largura da sua
  fonte (Bangers estreita; Arial, Cinzel e Orbitron largas), e
  `overflow-wrap:anywhere` virou `break-word` nas caixas: nada é
  espremido letra por letra em nenhum dos 4 temas.
- Contraste corrigido nos estados ligados do neon (aba ativa,
  acordeão, total da rolagem) e nos títulos do Escudo/login do
  mestre em papel, pergaminho e neon.

## Mapa limpo no celular

- No celular (até 760px) a barra de cima do mapa (voltar, título,
  canal, imagem, apresentar, Mapa IA, token, grade, ajustar, zoom)
  vira uma **gaveta recolhível**: o mapa abre limpo ocupando a tela
  até o dock e sobra só a abinha **🗺 Mapa** pendurada no topo —
  toque ou arraste pra baixo pra abrir, toque em **Recolher**,
  arraste pra cima, toque no mapa ou Esc pra recolher. Aberta, ela
  desce sobre o mapa com os controles em grade (canal e ações sem
  corte) e rola por dentro sem cobrir dock, bandeja nem histórico.
  Escolher uma ação devolve o mapa limpo (zoom fica aberto pra
  repetir). No PC a barra continua fixa no topo, como antes.
- O dock de ferramentas no celular tem botões largos (64px) com o
  **rótulo inteiro legível** (Mão, Token, Névoa, Desenhar, Medir,
  Área, Alvo, Ponteiro, Texto), rolando de lado; a ferramenta
  escolhida entra inteira na vista sozinha.
- A abinha da campanha ganhou largura/respiro garantidos (44px,
  área segura respeitada, aberta sem sair da tela) — não fica mais
  cortada na borda esquerda. Vale nos 4 temas.

## Entrada na mesa com aprovação do mestre

- Entrar pelo código não entra direto: vira **pedido de entrada** e o
  jogador fica **aguardando aprovação** (pasta marcada na aba
  Campanhas, sem abrir mapa/sala). O mestre que criou a mesa é
  **notificado dentro do site** — aviso na tela, selo na aba Campanhas
  e na gaveta — e decide no cartão **👥 Jogadores da mesa** (na gaveta
  da campanha): **Permitir** coloca o jogador dentro; **Recusar** não
  deixa entrar e o jogador vê que foi recusado (pode pedir de novo
  pelo código). Membros atuais continuam dentro, sem novo pedido.
- **Banir** fica bem pequenininho e escondido, dentro de opções
  avançadas recolhidas no cartão de jogadores. Ao clicar, pergunta de
  novo se quer realmente banir e exige escrever **"aceitar"** pra
  confirmar (o servidor confere a mesma palavra). Banido perde o
  acesso na hora, as fichas desvinculam da mesa e o código não deixa
  ele pedir entrada de novo. **Desbanir** libera pedir de novo pelo
  código — a entrada continua dependendo da aprovação do mestre.
- Permissões conferidas no servidor: só o mestre da mesa aprova,
  recusa, bane e desbane; jogador aguardando/recusado/banido não
  acessa mapa, sala, chat nem escudo (403). PWA `codex-v14`.

## Perfil e conversas privadas

- Aba **💬 Conversas**: cada conta tem um **perfil** — nome de
  exibição, foto/avatar (com o ajustador de proporção, hospedada no
  servidor igual aos retratos) e bio curta. A foto de perfil é
  pública dentro do site (quem está logado vê); nome/bio aparecem na
  busca, nas conversas e no cartão de perfil.
- **Busca de usuários** por nome de exibição ou @login (com luzinha
  de online) pra ver o perfil e começar uma **conversa privada 1x1**
  (reabrir com a mesma pessoa volta pra mesma conversa).
- **Grupos de amizade**: nome + amigos escolhidos; qualquer membro
  adiciona amigos, quem criou renomeia e remove membros, qualquer um
  sai (se o dono sai, o próximo vira dono; grupo vazio some).
- **Não lidas**: selo na aba Conversas e em cada conversa; poll leve
  de 4s com a aba visível atualiza selo e conversa aberta sem apagar
  o que está sendo digitado. No celular a lista e a conversa se
  alternam (botão ← Conversas); no PC ficam lado a lado.
- **Só participantes leem**: o servidor confere membro em ler,
  enviar, marcar lida e mexer no grupo — quem está fora leva 403,
  inclusive a conta ADM (mesma regra da anotação privada e do
  sussurro). Mensagens ficam no estado (`socialChats`), até 1.000
  por conversa. Vale nos 4 temas. PWA `codex-v15`.

## Vincular Discord e molduras do avatar

- No perfil (aba 💬 Conversas) tem o botão **🎮 Vincular Discord**:
  a pessoa autoriza no Discord (escopo `identify`, só identidade) e
  o site importa a **foto de perfil** (baixada e hospedada no site,
  igual retrato) e o **nome** do Discord pro perfil. Dá pra
  **atualizar** (vincular de novo) e **desvincular** (foto/nome
  importados ficam). Um Discord só vincula a uma conta do CODEX.
  O token do Discord é usado uma vez e descartado; no perfil fica
  só id, @usuário e nome (o cartão de perfil mostra o selo 🎮).
- **Pra ligar o vínculo** (quem cuida do site, uma vez só):
  1. Em <https://discord.com/developers/applications>, **New
     Application** (nome ex.: CODEX).
  2. Na aba **OAuth2** do app, em **Redirects**, cadastre a URI de
     retorno exatamente: `https://codex-rpg-aatm.onrender.com/api/discord/callback`
     (troque pelo domínio do seu site se for outro).
  3. Copie o **Client ID** e o **Client Secret** (aba OAuth2) e
     defina no Render (Environment) `DISCORD_CLIENT_ID` e
     `DISCORD_CLIENT_SECRET`. Se o domínio mudar, defina também
     `DISCORD_REDIRECT_URI` com a URI cadastrada no passo 2.
  4. Redeploy/restart e pronto: o botão aparece no perfil.
  Sem as variáveis o site funciona normal e o perfil mostra o que
  falta (nome das variáveis e a URI pra cadastrar), sem quebrar nada.
  Segredo nunca vai pro código/repositório — só variável de ambiente.
- **Molduras/auras do avatar**: no perfil **e nas Configurações
  (⚙️)**, com a mesma prévia e salvando do mesmo jeito, escolha
  entre sem moldura, **dourada 👑, neon 🌌, fogo 🔥, gelo ❄️,
  sombra 🌑, natureza 🌿 e arcana 🔮** — anel animado com brilho
  ao redor da foto, aparecendo no perfil, na busca, nas conversas,
  nos grupos (inclusive ao lado do nome nas mensagens) e na aba
  ADM. Vale nos 4 temas e respeita `prefers-reduced-motion`.
  Sem login, as Configurações só avisam pra entrar na conta.
- **Chamas de Prometeu 🔥**: moldura épica exclusiva da conta
  ADM/Prometheus — coroa de fogo em camadas, línguas de chama
  tremulando ao redor do avatar, faíscas e brilho intenso, com
  movimento fluido e visível. Só aparece no seletor do ADM (no
  perfil e nas Configurações) e o servidor recusa essa moldura
  para qualquer outra conta. PWA `codex-v19`.

## Notificação de mensagem e chat melhorado

- **Aviso de mensagem nova**: quando chega mensagem privada ou de
  grupo e a pessoa não está olhando aquela conversa, aparece um
  **toast** no canto da tela com foto/moldura de quem mandou, nome
  (e o grupo, se for grupo) e prévia da mensagem — tocar abre a
  conversa. O **selo de não lidas** continua na aba Conversas e em
  cada conversa (linha destacada), e a contagem também vai pro
  título da aba e pro ícone do app instalado quando o navegador
  permite.
- **Som desligável**: somzinho gerado no aparelho ao chegar
  mensagem, com caixa pra desligar na aba Conversas
  (🔔 Notificações de mensagem). Aviso na tela também desliga ali.
  Preferências salvas por conta neste aparelho.
- **Notificação do navegador/PWA**: botão pra ativar (pede a
  permissão do navegador); com ela ligada, mensagem nova vira
  notificação do sistema enquanto o site/app está aberto, mesmo
  com a aba em segundo plano, e o clique abre a conversa certa.
  Com o site totalmente fechado não há aviso (isso pediria Web
  Push com servidor de push — fica como próximo passo possível).
  Nada é marcado como lido com a aba escondida.
- **Chat mais prático**: bolhas agrupadas (mensagens seguidas da
  mesma pessoa viram um bloco, com foto/moldura do autor e nome no
  grupo), horário dentro da bolha, separador por dia
  (Hoje/Ontem/data), divisor **Novas mensagens** onde começam as
  não lidas, rolagem pro fim ao abrir/enviar e botão
  **↓ N mensagens novas** quando a pessoa rolou pra cima lendo o
  histórico (a tela não é puxada). Campo de escrita **cresce**
  conforme o texto, **Enter envia** e Shift+Enter pula linha;
  rascunho não enviado fica guardado ao trocar de conversa.
  Celular e PC, nos 4 temas. PWA `codex-v18`.

## Leva 3 (itens 14–19)

- **📞 Chamada de voz/vídeo na campanha** (`public/call.js` +
  sinalização em `leva3-server.js`): WebRTC em malha (mesh) entre os
  navegadores, grupo pequeno (~4–6 pessoas; cada um manda o vídeo pra
  todos, então celular fraco sofre com muita gente). Entrar/sair,
  mudo, câmera liga/desliga e só-voz; grade de vídeos no celular e no
  PC, nos 4 temas. Só membro da campanha entra (servidor confere).
  Sem TURN configurado usa STUN público: em rede comum conecta; em
  rede muito fechada (CGNAT/NAT simétrico, alguns 4G) pode não
  conectar — aí defina `TURN_URL`/`TURN_USERNAME`/`TURN_CREDENTIAL`
  no ambiente (serviço TURN próprio ou contratado). O áudio/vídeo
  vai direto entre os aparelhos; o servidor só sinaliza.
- **⚔ Ataque mirado aplicando dano sozinho**: no token alvo, escolher
  atacante (meu token/personagem; mestre, qualquer um), arma da ficha
  ou manual (bônus/dano/tipo), vantagem/desvantagem — o servidor rola
  contra a CA do alvo (token, ficha, NPC ou ficha de NPC), crítico
  dobra os dados de dano, resistência corta metade, vulnerabilidade
  dobra, imunidade zera, PV temporário absorve primeiro e a CD de
  concentração aparece quando o alvo está concentrando. Resultado no
  feed da campanha e PV atualizado na ficha e no token.
- **👁 Visão do token / iluminação dinâmica**: cada token tem raio de
  visão e de luz (em quadrados), CA e tipos de dano no painel. O
  mestre liga a iluminação do canal: jogador só enxerga dentro da
  visão dos tokens dele e das fontes de luz (o resto escurece no
  mapa e token fora da visão nem sai do servidor); mestre vê tudo
  com véu leve. Versão simples, sem paredes/portas — círculo de
  visão, como combinado na pesquisa.
- **⚡ Tempo real (SSE)**: um fluxo `/api/realtime/stream` empurra
  aviso de mudança (rolagem, chat, mapa, apresentação, conversa,
  pedido de entrada, chamada) e a tela atualiza na hora; os polls
  antigos viram reserva lenta enquanto o SSE está vivo e voltam ao
  ritmo normal se ele cair. O evento leva só o tipo e a campanha —
  sussurro, conversa privada e segredo do escudo continuam filtrados
  nas rotas de sempre (nem o ADM recebe conteúdo alheio).
- **🧪 Homebrew** (aba Oficina): criar/editar magia, item, talento,
  classe simples e raça/espécie próprios, compartilhar com uma
  campanha (membros veem, só o dono edita/apaga) e mandar pra ficha
  com **＋ ficha**. Classe homebrew entra nas opções de multiclasse;
  raça/espécie homebrew (tamanho, deslocamento, visão no escuro,
  linhagem opcional e traços) aplica na ficha escolhida. **Limite de
  10 por categoria por conta** (magias, itens, talentos, classes e
  raças/espécies contam separados), com contador visível na Oficina
  (`3/10`, “cheio” ao atingir) e conferência no servidor: quem já
  tinha mais não perde nada — continua vendo/editando/usando, só não
  cria outro daquela categoria até apagar e voltar pra baixo do
  limite. PWA `codex-v25`.
- **Multiclasse**: personagem com várias classes (nível total =
  soma, proficiência pelo total, espaços pela tabela de conjurador
  multiclasse e pacto do Bruxo separado, PV automático somando os
  dados de vida). Resistências/vulnerabilidades/imunidades editáveis
  na ficha e usadas pelo ataque mirado.
- **🌀 Ficha de Ordem Paranormal** (aba Oficina): agente completo —
  classe/origem/trilha/NEX, atributos, PV/PE/SAN, Defesa, perícias
  com grau (treinado/veterano/expert), rituais com custo de PE,
  poderes, inventário e notas. Tocar na perícia rola no padrão do
  sistema (atributo N = N#d20 mantém o maior; 0 = 2#d20 mantém o
  menor, + grau), ritual gasta PE e a rolagem pode ir pro feed da
  campanha ligada. Ficha é da conta (não conta no limite de 5
  personagens de D&D).
- PWA `codex-v20` (precache inclui `call.js` e `leva3.js`).

## Layout enxuto (engrenagem ⚙️)

Leitura e teste do site inteiro (abas, fluxos, celular/PC, 4 temas) com
reorganização pra ficar menos poluído: o essencial fica à mostra e as
ações secundárias moram numa engrenagenzinha ⚙️ que abre um menu pequeno
— foto/mostrar pra mesa/backup/apagar no cartão do personagem; foto,
editar, macros, imprimir e backup no topo da ficha (descansos e subir de
nível continuam visíveis); importar JSON nas engrenagens de Personagens e
Campanhas; revelado/backup/sair-apagar na sala da campanha;
configurações/instalar/sair na engrenagem do cabeçalho; editar/foto do
perfil na engrenagem e molduras/Discord/notificações recolhidos em dobras
na aba Conversas. Explicações longas viraram "ⓘ Como funciona" recolhido
ou texto curto. A engrenagem fecha ao clicar fora, escolher ou Esc.
Correção junto: `class-details.js` saiu do precache do PWA (o comentário
já dizia que não entrava, mas a lista ainda tinha — 83 KB a menos por
atualização). Cache `codex-v21`.

Correção da engrenagem: o menu ⚙️ agora é preso dentro da tela ao abrir
(`placeGearPop` em `public/app.js`) — engrenagem encostada na esquerda
(ex.: aba ADM no celular) não joga mais o menu pra fora cortado; sem
espaço embaixo ele abre pra cima, com largura/altura máximas da tela e
rolagem própria. Vale pra todas as engrenagens, celular e PC, 4 temas.
Cache `codex-v22`.


## Conjurar clicando na magia

Na seção **Magias e espaços** da ficha, clicar numa magia (ou no botão
**✨ Conjurar**) abre uma confirmação simples: campanha/chat da mesa e
como conjurar — truque sem custo, uso gratuito do talento quando houver,
ou o espaço de magia escolhido (inclui conjurar com espaço maior e de
pacto). Confirmando, o servidor gasta o espaço e posta no chat da
campanha, na mesma requisição, um cartão com quem conjurou, nome da
magia em português · inglês, nível, resumo, detalhe, dano/cura e
CD/ataque de magia quando a magia pede; magia de concentração já marca
a concentração na ficha. O cartão aparece no histórico sempre visível,
no feed da sala e no histórico completo. `requestId` idempotente e
trava no botão impedem envio duplicado por clique duplo. Personagem
precisa estar ligado à campanha e ser participante dela; ficha completa
de NPC conjura só pelo mestre, com o Escudo desbloqueado, e a mensagem
sai como NPC. Funciona na ficha-janela e na ficha aberta pelo token no
mapa, celular e PC, nos 4 temas. Cache `codex-v23`.

## Nick estilizado e comunidade de homebrew

- **✍️ Nick estilizado** (em **Configurações ⚙️**, junto de temas e
  molduras, sincronizado com o perfil): editor com texto base, prévia
  ao vivo e grade de estilos de letras especiais Unicode — negrito,
  itálico, negrito itálico, gótico, gótico negrito, script, script
  negrito, traço duplo, sans (e negrito/itálico), monoespaçada,
  bolha, bolha cheia, quadrado, quadrado cheio, largo, pequeno,
  sobrescrito, riscado, sublinhado e espaçado. Tocar num estilo
  aplica e salva num toque; também dá pra ajustar o nick final na
  mão ou remover. Acentos sobrevivem à troca de estilo. O nick
  aparece no lugar do nome no perfil, na busca, nas conversas e
  grupos (inclusive toast/notificação), no chat da campanha
  (histórico, feed, sussurro e participantes), nos membros/pedidos
  da mesa, no cabeçalho, na chamada e na aba ADM — o @login e o nome
  de exibição continuam existindo (busca acha pelo nome comum, sem
  precisar digitar as letras especiais). Limite de 40 caracteres
  visíveis e saneamento no servidor (`sanitizeNick` em
  `social-server.js`): sem caracteres de controle, bidi/zero-width
  nem pilha de acentos combinantes (zalgo). Falando como NPC, o nick
  não sai no payload, igual ao login.
- **🔥 Letras de Fogo de Prometeu**: letra modificada exclusiva da
  conta ADM/Prometheus, igual à moldura Chamas de Prometeu — cartão
  próprio no editor de nick das Configurações (só ele vê) que faz
  as letras do nick virarem fogo animado (gradiente incandescente
  subindo, brilho pulsante e labareda tremulando atrás, CSS
  `.nick-fire`) onde o nick aparece: perfil, busca, conversas,
  grupos, toast, chat da campanha (histórico, feed, cartão de magia
  e sussurro), membros da mesa, cabeçalho, chamada, Oficina/
  comunidade (dono e crédito), escudo, mapa e aba ADM. O efeito
  mora em `profile.nickStyle = 'fogo-prometeu'`; o servidor confere
  (`nickStyleOk` em `social-server.js`) e recusa/strip se uma conta
  comum tentar salvar ou já tiver esse valor gravado. Tocar de novo
  no cartão desliga; remover o nick também apaga o fogo. Respeita
  `prefers-reduced-motion`. Cache `codex-v28`.
- **🌐 Comunidade de homebrew** (subaba da Oficina): publicar é
  escolha do criador, nunca automático — botão **🌐 Publicar** no
  cartão do homebrew (ou a caixa "Publicar na comunidade" no
  formulário); **Despublicar** tira da comunidade na hora e o
  homebrew continua na Oficina do dono. A página da comunidade tem
  **busca** (nome, descrição, detalhes e criador, sem precisar de
  acento) e filtro por categoria, e só mostra o que está publicado
  (conferido no servidor: não publicado não aparece nem na busca e
  copiar um não publicado devolve 404). Quem encontra pode
  **📥 Pegar pra minha Oficina** — cópia própria respeitando o limite
  de 10/categoria, com **crédito ao criador original** guardado na
  cópia (selo no cartão, crédito ao colocar na ficha e na criação
  guiada; pegar de novo não duplica) — ou **🧭 Usar na guiada**,
  que abre a criação guiada já com a criação pré-selecionada no
  passo certo (raça, classe, magia, item ou talento), também com
  crédito nas características/descrição da ficha montada. Cache
  `codex-v26`.
- **🩺 Diagnóstico completo (2026-12-23)**: varredura nos dois
  sistemas (criação, ficha, biblioteca, campanhas/mapa/chat, escudo,
  oficina/comunidade, perfil/conversas, servidor, celular e 4 temas)
  com correções em servidor e cliente. Servidor: fila serializada de
  saves com escrita atômica e backup de arquivo corrompido (sem
  regredir estado nem zerar em silêncio), posse de token no mapa
  (jogador não substitui/edita token oculto ou alheio) e PV/CA de
  monstro não revelado fora do payload do jogador/backup, ficha não
  liga em campanha sem ser membro, retrato/imagem só com posse,
  rate-limit em login/cadastro/código, código de campanha único com
  crypto e rotação pelo mestre (`POST /api/campaigns/code`), sessão
  expira em 30 dias, body malformado não derruba rota (413 limpo em
  corpo gigante), ataque mirado usa a CA real do NPC sem vazar CA/PV
  exatos no feed, trocar senha do Escudo revoga desbloqueios,
  rolagem sem `total: null` e feed com teto, SSE só pra membros da
  campanha, iniciativa sem ids duplicados, classe homebrew T20
  persiste com os stats dela. O bloco `ADMIN_RESET` foi removido do
  código. Cliente D&D: janela minimizada não duplica IDs da ficha,
  salvar que falha avisa e desfaz o fantasma, trava de clique duplo
  (subir de nível/criar/descanso), antecedente da guiada com bônus
  certo, filtros da biblioteca não vazam pra Classes, tema neon
  legível no pop-up de escolhas e nas abas T20, ficha só-leitura não
  muta, level-up respeita escolha opcional, expertise/atributos da
  guiada validados, scroll e digitação preservados nos re-renders,
  armadura pesada ignora Destreza negativa. Cliente T20/módulos:
  level-up de Humano/Osteon destravado, bônus Kallyanach +1/+1
  inteiro, trocar raça/classe/origem aplica atributos/perícias/
  traços, homebrew Usar (monstro/classe/item) funciona, busca não
  come o primeiro clique, subir nível digitando abre as escolhas,
  escudos sem pular pro topo nem apagar edição, biblioteca "Tudo"
  com mostrar mais, guiada avisa pontos/perícias fora do padrão,
  mapa sem corrida de canal/fila/poll, Oficina sem apagar
  formulário. Cache `codex-v35`.
- **🎲 Bandeja de dados D&D em gaveta dupla (2026-12-24)**: a barra do
  resultado (total + última rolagem) fica sempre à mostra e as abinhas
  abrem/fecham duas gavetas, uma por vez — 🎲 **Rolagem**
  (Normal/Vantagem/Desvantagem + expressão livre) e ★ **Macros**
  (favoritas, chips quebrando de linha e rolando por dentro se forem
  muitas). Tocar na gaveta aberta fecha as duas e a bandeja encolhe
  pra só a barra, devolvendo espaço pra ficha; a escolha fica lembrada
  no aparelho (primeira vez a de rolagem nasce aberta) e Esc fecha.
  Vantagem/Desvantagem ligada ganha selo na abinha, visível mesmo com
  a gaveta fechada. A altura real segue medida (`--tray-h`), então a
  reserva de espaço acompanha abrir/fechar sem sobrepor a ficha, no
  celular e nos 4 temas. Cache `codex-v36`.
- **🏰 Campanhas — levas A/B/C (2026-12-24)**: painel "Campanha viva"
  na gaveta (`public/campaign-plus.js` + `campaign-plus-server.js` +
  adaptador): Hoje na mesa, diário de sessões (prep secreto, recap,
  rascunho do feed), missões/relógios/facções/segredos com pistas,
  bolso do grupo (fundo, dividir butim, transferir item), sessão
  recorrente + presença, busca única com permissão, cena pronta
  (snapshot automático pré-sessão), pastas/cena de pouso, assets,
  modelos/regras da casa/sessão zero, co-mestre (Escudo/mapa como
  mestre, sem código da mesa), espectador (só assiste), ver como
  jogador, permissão por jogador + segredo na página, calendário do
  mundo + linha do tempo, @menções/backlinks/grafo, convite por link
  (espectador sem conta via guest, resgate após login), Web Push
  (VAPID gerado no estado ou por env; handler no SW) e vista
  unificada D&D/Tormenta/Ordem. Mapa/combate: pins ligados ao mundo,
  banner de turno + "sua vez", duração de condições, resistência em
  massa/área, iniciativa agrupada + lendárias/covil/reação, resumo
  do combate, alinhar grade à imagem, paredes/portas/janelas com
  visão poligonal e névoa explorada, clima, grade hexagonal e
  telhado/copa. Diagnóstico local: sintaxe de todos os JS, servidor
  descartável 38/38 (fluxo completo + vazamento) e unitários de
  mapa/iniciativa. Cache `codex-v37`.
- **🛡️ Armadura +1 e escudo +1 do Aurelian (2026-12-25)**: bônus
  mágico de armadura/escudo virou campo da ficha D&D
  (`armorMagicBonus`/`shieldMagicBonus`, +0 a +3, seletores no
  Combate), somado na CA automática no cliente (`rules.js`) e no
  servidor (`sanitizeChar`, espelho). A ficha existente do Aurelian
  migra sozinha na primeira vista/lista/salvamento: campos nascem
  +1/+1, escudo equipado, Cota de Malha assumida se nenhuma armadura
  estava marcada e CA manual 18 → 20 (só o migrado, nunca de novo
  depois de gravado). Cache `codex-v39`.
