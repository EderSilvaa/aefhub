---
name: desfazer
description: Volta o AEF Hub no ar para como estava antes de uma publicação, sem apagar o histórico. Use quando a pessoa disser que algo quebrou ou parou de funcionar depois de publicar, ou pedir para desfazer, voltar atrás ou voltar à versão anterior.
---

# Desfazer uma publicação do Hub

O objetivo é deixar o Hub como estava, **sem apagar nada**: você cria uma correção nova que desfaz a publicação escolhida (`git revert`). Nunca use `git reset --hard` em algo já publicado, nem `git push --force`.

**Isso volta só o código, não o banco de dados.** Os dados que a equipe gravou continuam lá, e o SQL que já foi rodado continua valendo.

1. **Atualize:** vá para a `main`, rode `git fetch` e `git pull --ff-only`.
2. **Se houver mudanças ainda não publicadas** (`git status` mostra arquivos alterados), pergunte se a pessoa quer só descartar o que ainda não foi ao ar. Mostre os arquivos, confirme e use `git restore <arquivo>`. Isso não mexe no Hub no ar.
3. **Mostre as últimas publicações** em português: `git log --oneline -10 --date=format:"%d/%m %H:%M" --format="%h %ad %s" origin/main`. Traduza as mensagens para algo que a pessoa entenda, numeradas ("1. hoje 14:20 — inscrição pede tamanho da camisa").
4. **Pergunte qual desfazer** e confirme: "Vou voltar o Hub para como estava antes de: <o que foi>. Posso?"
5. **Confira se aquela publicação veio com SQL** (`git show --stat <código>` mostra se tem arquivo em `supabase/sql/`). Se veio:
   - o código antigo pode não combinar com o banco novo. Em geral, coluna ou tabela a mais não atrapalha o código antigo, mas confira;
   - **não apague nada do banco por conta própria.** Se for preciso um SQL de volta, siga as regras de banco do `CLAUDE.md` (explicar, backup, confirmação).
6. **Desfaça:** `git revert --no-edit <código>`. Para várias seguidas, do mais novo para o mais antigo, uma por vez. Se der conflito, `git revert --abort`, explique e veja com a pessoa.
7. **Teste** rapidamente (siga o `/testar`, com `npm run build`).
8. **Publique** com o "pode" da pessoa: `git push origin main`. Confira no ar como no `/publicar`.
9. **Conte:** o Hub voltou a funcionar como antes de X. A mudança desfeita continua no histórico, então dá para refazer depois.
