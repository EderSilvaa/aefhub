---
name: publicar
description: Coloca no ar (hub.amoremfoco.org) as mudanças feitas no AEF Hub, depois de testar, mostrar um resumo e receber o "pode publicar" da pessoa. Use quando a pessoa pedir para publicar, subir, colocar no ar ou atualizar o Hub de verdade.
---

# Publicar o Hub

Publicar = enviar para a `main` no GitHub. A Vercel põe no ar sozinha em 1 ou 2 minutos, para toda a equipe. **Só siga com o "pode publicar" da pessoa nesta conversa.**

1. **Confira onde você está:** `git status` e `git branch --show-current`. Precisa estar na `main`. Se estiver em outra branch, explique e pergunte.
2. **Atualize:** `git fetch` e `git pull --ff-only`. Se der conflito ou recusar, **pare**: outra pessoa mudou o Hub ao mesmo tempo. Resolva com cuidado, mostrando o que vai ficar. Nunca use `--force`.
3. **Veja tudo o que vai subir:** `git log --oneline origin/main..HEAD` (publicações gravadas aqui e ainda não enviadas) e `git status` (mudanças ainda não gravadas).
   - Se aparecer algo que **não** é do pedido de agora, pergunte se deve ir junto antes de seguir. Pode ser trabalho de outra conversa que ainda não foi aprovado.
4. **Banco de dados:** se a mudança precisa de SQL novo (`supabase/sql/`), confirme com a pessoa que ele **já foi rodado no Supabase** e deu certo. Se não foi, pare aqui e guie a pessoa a rodar primeiro (veja o `CLAUDE.md`).
5. **Teste**, se ainda não testou depois da última mudança (siga o `/testar`, inclusive o `npm run build`).
6. **Mostre o resumo** em português, por exemplo: "Vou publicar: a tela de inscrição passa a pedir o tamanho da camisa." Diga quem vai notar a mudança.
   - Adicione os arquivos um por um (`git add <arquivo>`), nunca `git add -A` ou `git add .` sem olhar.
   - Nunca publique `.env.local`, chaves, senhas, planilhas ou arquivos com dados de pessoas. Também não publique `dist/`, `node_modules/` nem `.claude/settings.local.json`.
7. **Pergunte:** "Posso publicar?" e espere o sim.
8. **Grave e envie:** `git commit` com uma mensagem curta em português (ex.: "Inscrição: pergunta o tamanho da camisa") e `git push origin main`.
   - Se o push for recusado por permissão, explique que a pessoa ainda não tem acesso ao GitHub do Amor em Foco. As mudanças ficam guardadas no computador.
9. **Confira no ar:** espere 1 ou 2 minutos, abra https://hub.amoremfoco.org e veja se a tela carrega. Quem estiver com o Hub aberto ou instalado no celular recebe o aviso "Nova versão, toque para atualizar".
10. **Conte o resultado:** o que foi ao ar.

Se algo der errado depois de publicar, ofereça o `/desfazer`.
