# Gravador das aulas "Como usar"

Grava a tela real do Hub no modo demonstração, com pessoas inventadas. Não usa o banco de verdade.

1. Subir o demo: `npm run dev:demo`.
2. Definir `AULA_DIR` (uma pasta fora do projeto) e `AULA_FONTES` (a pasta `assets/fonts` do projeto do site).
3. `python docs/videos/gravador/desenhos.py` cria a foto e a nota inventadas (aulas 8, 11 e 13).
4. `node docs/videos/gravador/aula-06.mjs` tira as telas e anota os toques. Se um botão mudou de nome, ele avisa qual não achou e salva `erro.jpg`.
5. `python docs/videos/gravador/montar.py 6` monta `aula-06.mp4` com as legendas (precisa de Pillow e ffmpeg).

- Os passos e as legendas ficam em cada `aula-NN.mjs`. O que é comum está em `aula.mjs` e `navegador.mjs`.
- `exemplos.mjs` tem os dados inventados que entram só no navegador da gravação; o código do Hub não muda.
- A aula 12 mostra a Transparência: precisa da pasta `publico` do site servida em `http://127.0.0.1:8093`. O relatório que aparece é de mentira, sem falar com o banco.
- A aula 13 abre `AULA_DIR/anuario.html`, um Relatório Anual de exemplo (cópia em `anuario-exemplo.html`).
