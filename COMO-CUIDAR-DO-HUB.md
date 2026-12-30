# Como cuidar do AEF Hub

Guia para a equipe. Você **não precisa saber programar**: quem mexe no código é o Claude. Você diz o que quer, em português, confere o resultado e autoriza a publicação.

O Hub fica em **https://hub.amoremfoco.org**. É o sistema que a equipe usa todo dia, com os dados dos voluntários. Por isso o cuidado aqui é maior que no site.

---

## 0. Primeiro: precisa mesmo mexer no código?

Muita coisa se faz **dentro do próprio Hub**, sem o Claude:

| Quero... | Onde |
|---|---|
| Dar acesso a uma pessoa nova da equipe | **RH → Acessos** (só quem tem perfil RH ou Super Admin) |
| Criar uma ação, abrir inscrições, sortear a equipe, inventário | **Operações** |
| Cadastrar ou editar voluntário, ver frequência | **RH** |
| Escrever um aviso no mural, abrir uma votação | **Início** |
| Guardar documentos | **Documentos** |
| Publicar um Relatório Final na Transparência do site (ou tirar de lá) | **Documentos**, abra o relatório e toque em **Publicar no site** (Diretoria, Jurídico e Super Admin) |
| Fazer o Relatório Anual (o "anuário") e a versão para empresas | **Documentos → Relatório Anual → Copiar pedido**, e colar numa conversa nova do Claude. Ele devolve um arquivo: abra no Chrome do computador, clique nos quadros rosa para pôr as fotos e toque em **Salvar em PDF** na mesma hora |

Use o Claude quando quiser **mudar como o Hub funciona**: um campo novo na inscrição, uma tela nova, um botão que falta, um texto errado, algo que quebrou.

Se não souber se precisa de código, pergunte ao Claude: "Quero fazer X no Hub, onde eu faço isso?"

---

## 1. Preparar o computador (só na primeira vez)

1. **O app do Claude no computador**, aba **Code** (precisa de um plano pago do Claude).
2. **Uma conta no GitHub** com acesso ao Hub. Peça a quem administra a conta do Amor em Foco no GitHub.
3. **Dois programas gratuitos.** Instale clicando em "próximo" até o fim:
   - **Git**: https://git-scm.com/downloads
   - **Node.js** (versão "LTS"): https://nodejs.org

Depois, no Claude (aba **Code**), peça:

> Baixa o AEF Hub do GitHub para a pasta Documentos, instala o que precisar e abre ele aqui.

Você **não** precisa das senhas do banco de dados para mexer no Hub. O teste usa o modo demonstração, e a publicação usa as senhas que já estão guardadas na Vercel.

---

## 2. Como pedir mudanças

Abra a pasta do Hub no Claude e escreva normalmente. Exemplos:

- "Na inscrição das ações, quero perguntar também o tamanho da camisa."
- "O botão de salvar no inventário está cortado no celular."
- "Muda o texto da tela de boas-vindas para…"
- "Quero uma lista dos voluntários que faltaram mais de 2 vezes."

O Claude conhece o Hub e as regras do Amor em Foco: ele lê sozinho o arquivo `CLAUDE.md`. **Um pedido por vez** funciona melhor.

---

## 3. Os três comandos

| Comando | O que faz |
|---|---|
| **/testar** | Abre o Hub no **modo demonstração**, só no seu computador, com pessoas e dados **inventados**. Dá para clicar em tudo sem medo: nada mexe nos dados reais. Confere no computador e no celular. |
| **/publicar** | Coloca a mudança **no ar** para toda a equipe. O Claude mostra um resumo e só publica depois do seu "pode publicar". |
| **/desfazer** | Volta o Hub para como estava antes de uma publicação. Use se algo quebrou. |

O caminho normal é: **pedir → /testar → conferir → /publicar**.

---

## 4. Quando a mudança mexe no banco de dados

Algumas mudanças precisam de um ajuste no banco, por exemplo um campo novo para guardar o tamanho da camisa. Nesse caso o Claude vai:

1. te mandar um texto em **SQL** no chat;
2. pedir para você abrir o **Supabase** (supabase.com, conta do Amor em Foco), ir em **SQL Editor**, colar, clicar em **Run** e contar o que apareceu;
3. **só depois** publicar a mudança no Hub.

**Se o Claude disser que algo vai ser apagado**, pare e leia com calma. Antes de rodar, faça o **backup** que ele indicar. Na dúvida, não rode e chame alguém.

---

## 5. Regras de ouro

- **Os dados dos voluntários são sagrados.** Nunca cole planilhas, telefones ou documentos de voluntários no chat do Claude.
- **Teste sempre no modo demonstração** antes de publicar. Confira no celular: a equipe usa mais o celular.
- **Fotos de crianças** sempre com o rosto protegido (ferramenta **Proteção**, no Marketing).
- **Ordem certa:** primeiro roda o SQL no Supabase, depois publica.
- **Se algo quebrar:** **/desfazer**. O Hub volta em 1 ou 2 minutos. Os dados que a equipe já gravou não se perdem.

---

## 6. Se der problema

- **"Permission denied" ao publicar:** sua conta do GitHub ainda não tem acesso. Peça a quem administra a conta do Amor em Foco.
- **Publiquei e não mudou:** espere 2 minutos. Quem estiver com o Hub aberto vê o aviso "Nova versão, toque para atualizar".
- **O Hub quebrou depois de publicar:** **/desfazer**.
- **Alguém não consegue entrar:** quase sempre é acesso. Veja em **RH → Acessos** se a pessoa está cadastrada com o mesmo e-mail do Google que ela usa.
- **Não sei explicar o que eu quero:** mande um print da tela e circule o que quer mudar.

---

## 7. Perguntar ao Hub pelo Claude (conector)

Dá para ligar o Hub no seu Claude e perguntar direto, sem abrir o app: "quais as próximas ações?", "quantos inscritos tem o Natal Solidário?", "tem votação aberta?", "como foi a frequência este mês?", "o que está esperando por mim?", "o que temos no estoque?", "como está a arte que eu pedi?", "qual certidão está vencida?".

Dá também para pedir que ele crie: "pede uma arte da Ceia pro dia 10", "escreve um aviso da reunião de sábado", "me ajuda a montar o plano dessa ação".

**Como ligar (uma vez, cada pessoa no próprio Claude):**

1. No Claude, abra **Configurações → Conectores → Adicionar conector personalizado**.
2. Nome: **AEF Hub**. Endereço: `https://dddvylnxgqicfylxndpz.supabase.co/functions/v1/mcp`
3. Abra as **configurações avançadas** e, em **OAuth Client ID**, cole `477a2a39-8218-478b-b71b-efb86d0b7974`. Não é senha: só diz ao Hub que quem está pedindo é o Claude. O campo de *secret* fica vazio.
4. Clique em **Conectar**. Abre a tela do Hub: entre com o seu Google e escolha **Permitir consultar e criar** ou **Permitir só consultar**.
5. Pronto. Numa conversa, pergunte algo sobre o Hub.

**O que ele faz e o que não faz:**
- **Consulta** e, se você deixar, **cria** quatro coisas: pedido ao Marketing, aviso no mural, ação nova e rascunho do Plano de Ação.
- **Antes de criar, ele mostra como vai ficar e espera você confirmar.** Leia com calma: avisos e ações novas mandam notificação para o celular da equipe.
- **Não muda e não apaga nada** que já existe, não vota, não dá parecer e não finaliza ação. O plano fica em rascunho: quem envia é você, no Hub.
- Tem limite por dia: 3 avisos, 3 ações, 10 pedidos e 10 planos por pessoa.
- **Para deixar ou parar de deixar criar:** no Hub, toque na sua foto e procure **Claude**. Ali também aparece o que ele criou por você.
- Cada um vê **só o que já vê no Hub**, porque usa o próprio login.
- Não mostra telefone, documento pessoal ou saúde de voluntários. Para isso, use o próprio Hub.
- Da aba Documentos, mostra **só o título e as datas**, nunca o conteúdo, e os restritos não aparecem para ninguém.
- Do Inventário, não mostra quem doou.
- **Cuidado com nomes de pessoas** em avisos, resumos e títulos de documentos: o Claude lê esses textos.
- **Só toque em Permitir se foi você quem começou a conexão.** A autorização usa o seu acesso ao Hub. Se a tela aparecer do nada, recuse e avise a equipe.
- Para desligar: Configurações → Conectores → AEF Hub → Desconectar.

---

## 8. Onde estão as contas

| Serviço | Para que serve |
|---|---|
| **GitHub** | Guarda o código e o histórico de todas as mudanças. |
| **Vercel** (projeto "aefhub") | Coloca o Hub no ar. Publica sozinha a cada mudança enviada ao GitHub. |
| **Supabase** | Banco de dados, login e arquivos (fotos, documentos). |
| **Google Cloud** (projeto "AEF HUB") | Login com Google e ligação com o Google Drive do Marketing. |
| **Domínio** (hub.amoremfoco.org) | O endereço do Hub, configurado na Hostinger junto com o do site. |

Quem tem acesso a cada conta: *(preencher na passagem de bastão)*.
