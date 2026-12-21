---
name: testar
description: Abre o AEF Hub no modo demonstração (sem banco, com dados inventados) para conferir uma mudança no computador e no celular, e confere se a versão de publicação monta sem erro. Use quando a pessoa pedir para testar, ver como ficou ou conferir uma tela, e sempre antes de /publicar.
---

# Testar o Hub antes de publicar

Quem pediu não é técnico: faça tudo você e mostre o resultado. Fale em português simples.

**Teste sempre no modo demonstração.** Ele não conecta no banco: nada que você clicar mexe nos dados reais.

1. **Dependências:** se não existir a pasta `node_modules`, rode `npm install` (demora uns minutos na primeira vez).
2. **Ligue o modo demonstração** em segundo plano: `npm run dev:demo` (abre em http://localhost:5174). Se a porta já estiver em uso por um que você mesmo ligou nesta conversa, reaproveite.
3. **Entre** com um usuário de exemplo da tela de login (senha `amor123`). Use um perfil que tenha acesso ao que mudou. A lista está em `DEMO_USERS`, no `src/lib/access.js`.
4. **Vá até a tela que mudou e confira:**
   - a mudança funciona como a pessoa pediu, inclusive os botões (no modo demonstração dá para clicar à vontade);
   - **no celular (375 px)** e no computador: botões com pelo menos 44 px, nada cortado, sem rolagem para o lado;
   - sem erros no console do navegador;
   - as telas vizinhas continuam funcionando.
   - Se mudou a inscrição pública, abra `/inscricao/<id de uma ação de exemplo>`. Se mudou a avaliação, `/avaliacao/<id>`.
5. **Monte a versão de publicação:** `npm run build`. Precisa terminar com "built in". O aviso amarelo "Some chunks are larger than 500 kB" é normal e pode ser ignorado. Se der erro de verdade, corrija antes de seguir.
6. **Mostre para a pessoa** e diga em 2 ou 3 frases o que mudou e o que você conferiu. Se a mudança precisa de SQL no banco, lembre que ele tem que ser rodado no Supabase **antes** de publicar.
7. Volte o navegador ao tamanho normal e, se a pessoa não for mais usar, desligue o servidor que você ligou.

Não publique aqui. Se estiver tudo certo, pergunte se pode publicar (o próximo passo é `/publicar`).
