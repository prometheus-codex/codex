# CODEX — site próprio de fichas de D&D 2024

Aplicativo web independente (fora do Muse): login/senha, até 5 personagens por
conta, campanhas com feed de rolagens, fichas roláveis, criação guiada com as 13
classes, espécies e antecedentes, subir de nível, biblioteca buscável PT/EN com
link ao 5etools e importação de PDF com prévia editável.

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

A conta admin (primeiro cadastro com o login de `ADMIN_USERNAME`, enquanto
não houver nenhum admin) tem personagens ilimitados e o painel discreto de controle do
próximo d20 (exato ou mínimo, vale uma rolagem, não aparece no feed).

## Limitações honestas

- **Importação de PDF**: lê campos de ficha preenchível e texto embutido sem
  biblioteca externa. PDF escaneado (imagem) não tem texto — o site avisa e
  oferece preenchimento manual. Sempre confira a prévia antes de salvar.
- **Biblioteca**: índice buscável com nomes PT/EN, resumo curto e link direto
  ao 5etools. Texto completo de livros protegidos não é copiado; conteúdo do
  SRD 5.2 (licença CC) pode ser expandido livremente em `public/library.js`.
- Sessões e dados ficam num único registro JSON no Postgres — ótimo para um
  grupo de RPG; não é arquitetura para milhares de usuários simultâneos.
