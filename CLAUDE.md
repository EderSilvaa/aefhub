# AEF Hub — instruções para o Claude

O **AEF Hub** é o sistema interno do **Amor em Foco** (associação filantrópica de Belém, PA): voluntários, ações, equipe, inscrições, mural, votações, documentos, marketing, financeiro e inventário. No ar em **https://hub.amoremfoco.org**. É usado **de verdade, todos os dias**, e guarda dados pessoais de centenas de voluntários. **Perder ou vazar esses dados é o pior que pode acontecer.**

## Com quem você está falando

Quem cuida do Hub é a **equipe voluntária do Amor em Foco**. São pessoas que **não sabem programar**, mas usam IA no dia a dia. Por isso:

- Fale **em português simples**, sem jargão. Diga "a tela de inscrição da ação", não "o componente `InscricaoPublica`". Se precisar de um termo técnico, explique em meia frase.
- **Faça você mesmo** e mostre o resultado. Não peça para a pessoa mexer em código ou rodar comandos. A exceção é o banco de dados (veja abaixo): ali é a pessoa que cola o SQL no Supabase, com você guiando passo a passo.
- **Muita coisa não precisa de código.** Dar acesso a alguém novo, criar uma ação, cadastrar voluntário, escrever um aviso: tudo isso se faz **dentro do próprio Hub**. Antes de mexer no código, pergunte-se se a pessoa só precisa saber onde clicar. Se for isso, explique onde clicar.
- Antes de uma mudança grande ou ambígua, **confirme o que a pessoa quer** com uma pergunta curta e diga o que vai mudar para quem usa.
- **A equipe usa o Hub mais pelo celular.** Toda tela nova ou alterada precisa funcionar bem em 375 px: botões com pelo menos 44 px, nada cortado, sem rolagem para o lado.

## Regras que não mudam

1. **Nada vai ao ar sem a pessoa dizer "pode publicar".** Publicar = `git push` na `main` (a Vercel põe no ar sozinha em ~1 a 2 minutos). Use `/publicar`.
2. **No começo de cada conversa, atualize a pasta:** `git pull` na `main`. Outras pessoas também mexem no Hub. Se der conflito, pare e explique; não force nada.
3. **Nunca** use `git push --force`, nem `git reset --hard` em algo já publicado, nem apague histórico. Para voltar atrás, use `/desfazer`.
4. **Teste sempre no modo demonstração** (`/testar`): ele roda sem banco, com usuários e dados inventados. **Não rode o Hub local ligado ao banco real** (`npm run dev` com o `.env.local`) para testar botões que gravam, apagam ou enviam: isso mexe nos dados de verdade.
5. **Dados pessoais** (nome, telefone, e-mail, endereço, documentos, saúde, fotos de voluntários):
   - nunca copie dados reais para o código, para os dados de exemplo do modo demonstração, para o chat ou para arquivos do projeto;
   - nunca crie telas ou exportações que mostrem dados pessoais para quem não precisa;
   - fotos de crianças com o rosto protegido (o Hub tem a ferramenta **Proteção** no Marketing).
6. **Segredos:** o `.env.local` e a pasta `AEFHub-segredos` (fora do projeto) **nunca** entram no git nem no chat. No app só vai a chave pública (`VITE_SUPABASE_ANON_KEY`). A chave `service_role` do Supabase **nunca** vai para o código do app.
7. **Banco de dados:** siga a seção "Mudanças no banco de dados". Nunca apague tabela, coluna ou dados sem a pessoa entender e confirmar **e** sem um backup feito antes.
8. **Segurança do banco:** não afrouxe as regras de acesso (RLS/policies) e não abra funções para quem não está logado. As páginas públicas (inscrição e avaliação) e o site só usam funções específicas e limitadas. Se um pedido exigir abrir mais, explique o risco e proponha outro caminho.

## Como o Hub é feito

React 18 + Vite + Tailwind, com banco, login e arquivos no **Supabase**. Login com Google.

| O quê | Onde |
|---|---|
| Telas (módulos) | `src/modules/` — `Dashboard.jsx` (Início: mural, avisos de `Avisos.jsx`, votações de `Votacoes.jsx`), `RH.jsx` (voluntários, membros, parceiros, ocorrências, frequência; inclui `Acessos.jsx`), `Operacoes.jsx` e `AcaoEquipe.jsx` (ações, inscrições, sorteio, equipe, chamada; inclui `PlanoAcao.jsx`, `POPEditor.jsx` e `Inventario.jsx`), `Financeiro.jsx`, `Marketing.jsx` e `Acervo.jsx`, `Juridico.jsx` (aba **Documentos** no menu; o nome antigo era Jurídico), `Profile.jsx` (perfil) |
| Páginas sem login | `src/modules/InscricaoPublica.jsx` (`/inscricao/<ação>`) e `src/modules/AvaliacaoPublica.jsx` (`/avaliacao/<formulário>`). Também `src/modules/AutorizarClaude.jsx` (`/oauth/consent`), a tela onde o membro entra e permite o conector do Claude |
| Conversa com o banco | `src/data/*.js` — cada arquivo tem a versão do banco **e** a versão de demonstração (`const demo = supabase ? null : {...}`) |
| Perfis e quem vê o quê | `src/lib/access.js` (os usuários de demonstração também estão aqui) |
| Visual | `src/tokens.css` (cores e medidas) e um CSS por módulo em `src/` |
| Menu | `src/components/Navigation.jsx` |
| App instalável e notificações | `src/pwa/` |
| Boas-vindas e "Como usar" | `src/onboarding/` — as aulas de cada aba ficam em `aulas.js`, os vídeos em `public/videos/como-usar/` e o gravador em `docs/videos/gravador/` |
| Mudanças no banco (histórico) | `supabase/sql/0NN_nome.sql`, numerados em ordem |
| Funções no servidor | `supabase/functions/acervo` (Google Drive do Marketing), `supabase/functions/notificar` (notificações no celular) e `supabase/functions/mcp` (o conector do Claude, veja abaixo) |

**Ao mudar algo que lê ou grava dados, mude as duas versões** no `src/data/...`: a do banco e a de demonstração. Senão o modo demonstração quebra e a equipe perde o jeito seguro de testar.

### Decisões já tomadas (não trate como erro)
- **Acervo:** as fotos ficam só no Google Drive. A lista vem de um índice guardado no banco (SQL 046) que se atualiza sozinho, as miniaturas são pedidas em lotes e ficam no aparelho até a pessoa sair da conta. Nome, data, tipo, capa e "esconder" mudam só no Hub (tabela `acervo_pastas`), nunca no Drive. "Esconder" é arrumação, não segurança. A aba **Ações** mostra só fotos de ações; logos, patrocínio, corrida e artes vão para **Materiais**, com as logos juntas num álbum só. Quem separa são os nomes das pastas do Drive (`src/lib/acervoPastas.js`), e o "Tipo" escolhido em Arrumar vence.
- Finalizar uma ação sem ninguém na Coordenação e sem Plano de Ação aprovado é **permitido de propósito**.
- **Relatório Final no site:** a Diretoria, o Jurídico e o Super Admin publicam em Documentos, e ele aparece em amoremfoco.org/transparencia. Vai só uma versão pública, montada campo a campo no banco (SQL 044, `src/data/transparencia.js`): **nunca** inclua nomes da equipe, faltas, comprovantes ou ocorrências.
- **Contatos do site:** os formulários de Doação e Parceria do site abrem o e-mail **e** guardam uma cópia no Hub (RH > Pessoas > Empresas, SQL 047). Só Diretoria, Financeiro, RH e Super Admin veem, porque são telefones de doadores. O site só envia, nunca lê.
- **Parecer do Plano de Ação:** ninguém dá parecer no plano de uma ação pela qual é responsável. Se alguém do Financeiro (ou marcado como "Aprova o orçamento") é responsável, o parecer é do **presidente ou do vice**. O Hub reconhece os dois pelo **cargo** em RH > Acessos: quando a diretoria mudar, é preciso atualizar o cargo lá. A regra vale no banco (SQL 043).

## Mudanças no banco de dados

O banco fica no Supabase e **a pessoa roda o SQL** no painel do Supabase (menu **SQL Editor**). Você prepara.

1. Crie um arquivo novo `supabase/sql/0NN_nome_curto.sql` com o **próximo número** da pasta. Nunca edite um arquivo antigo que já foi rodado.
2. Escreva o SQL **seguro para rodar de novo** (`if not exists`, `create or replace`, `add column if not exists`). Comece com um comentário em português dizendo o que muda e se apaga algo. Termine com uma consulta de conferência (um `select` que mostra que deu certo).
3. **Se apagar ou mudar dados existentes** (`delete`, `drop`, `truncate`, `update` em massa, mudar tipo de coluna): pare, explique em português o que se perde e peça para a pessoa **fazer um backup antes** (Supabase → Database → Backups, ou exportar a tabela em CSV no Table Editor). Só siga com um "sim" claro.
4. **Cole o SQL inteiro no chat**, num bloco de código, e explique: "abra o Supabase, vá em SQL Editor, cole, clique em Run e me diga o que apareceu embaixo". A equipe copia do chat.
5. **Ordem certa:** primeiro a pessoa roda o SQL, depois você publica o código que usa a mudança. Se publicar antes, o Hub no ar quebra.
6. Funções do servidor (`supabase/functions/`) precisam de `npx supabase functions deploy <nome>`, com login no Supabase. É raro precisar mexer. Se precisar, explique o passo a passo e confira com a pessoa se ela tem acesso.

## Conector do Claude (função `mcp`)

Cada membro pode ligar o Hub no próprio Claude (Configurações → Conectores) e perguntar coisas como "quantos inscritos tem a ação de sábado?". Endereço do conector: `https://dddvylnxgqicfylxndpz.supabase.co/functions/v1/mcp`.

- **Consulta e cria, mas não muda nem apaga.** Cria só quatro coisas: pedido ao Marketing, aviso, ação e rascunho do Plano de Ação. Para acrescentar outra, converse antes com a pessoa: é uma decisão da equipe, não um ajuste.
- **Quem cria é a função `criar_pelo_claude` do banco (SQL 045)**, com o login da pessoa. Ela exige a permissão que a pessoa dá no Hub (tela `/oauth/consent` ou perfil → Claude), confere, devolve um código, só grava com esse código, limita por dia e registra em `claude_criacoes`. Não grave por outro caminho no `index.ts`.
- **Cada um entra com o próprio login** (servidor OAuth do Supabase + tela `/oauth/consent` do Hub). As consultas rodam com o login da pessoa, então valem as regras de acesso do banco. **Nunca** use a chave `service_role` nessa função.
- **Só o Claude está cadastrado** no Supabase (Authentication → OAuth Apps, cliente público, Client ID `477a2a39-8218-478b-b71b-efb86d0b7974`, retorno só para `https://claude.ai/api/mcp/auth_callback`). Quem conecta cola esse código nas configurações avançadas do conector.
- **Não ligue o "Allow Dynamic OAuth Apps"** no Supabase. Ele deixa qualquer um cadastrar um aplicativo que pede login em nome do Hub, e a autorização vale como o login da pessoa no banco, inclusive para gravar. Os limites do conector são da função `mcp` e do SQL 045, não do login.
- **Sem dados pessoais de voluntários:** só números e resumos. Nomes que aparecem são da equipe, como no Hub. Documentos só com título e datas (os restritos nunca saem), Inventário sem o doador e pedidos ao Marketing sem a descrição.
- **Ferramenta nova muda a política de privacidade** (amoremfoco.org/privacidade, no projeto do site): se o Claude passar a ler outro tipo de informação, atualize o texto antes ou junto.
- Para mudar, edite `supabase/functions/mcp/index.ts` (a lista `FERRAMENTAS` e o `executar`) e publique com `npx supabase functions deploy mcp --no-verify-jwt`. O "Verify JWT" fica desligado de propósito: o login é conferido dentro da função.

## Testar, publicar e desfazer

- `/testar` — sobe o Hub no **modo demonstração** (`npm run dev:demo`, em http://localhost:5174, entrar com um usuário de exemplo, senha `amor123`), confere a tela no computador e no celular (375 px) e roda `npm run build` para garantir que a versão de publicação monta sem erro.
- `/publicar` — confere o que mudou, mostra um resumo em português, pede o "pode publicar", grava e envia. Depois confere o Hub no ar.
- `/desfazer` — mostra as últimas publicações em português e volta a escolhida, sem apagar histórico. **Não desfaz mudanças no banco:** se a publicação veio com SQL, avise e veja com a pessoa se precisa de um SQL de volta.

Precisa de **Node.js** instalado e de `npm install` na primeira vez (cria a pasta `node_modules`). Se faltar, explique e faça.

## Acessos

Código no GitHub, publicação na Vercel (projeto "aefhub"), banco no Supabase, login pelo projeto Google Cloud "AEF HUB", todos na conta do Amor em Foco. Se o `git push` falhar por permissão, a pessoa ainda não tem acesso ao repositório no GitHub: explique e diga para pedir a quem administra a conta.
