import fs from "node:fs";
import { aula, D } from "./aula.mjs";
const foto = `data:image/jpeg;base64,${fs.readFileSync(`${D}/foto-protegida.jpg`).toString("base64")}`;
await aula({ n: 26, titulo: "Achar fotos no Acervo", usuario: "Duda Martins", trocas: { "/src/data/marketing.js": [[/https:\/\/picsum.photos\/seed\/[a-z0-9]+\/400\/300/g, foto]], "/src/data/acervo.js": [[/new Date\(2026, 10, /g, "new Date(2025, 2, "], [/new Date\(2025, 11, /g, "new Date(2024, 11, "], ["Arquivo 2025", "Arquivo 2024"]], "/src/modules/Acervo.jsx": [["Demonstração: fotos de exemplo. No Hub de verdade, aqui aparecem os álbuns do Drive da AEF.", "As fotos ficam guardadas no Drive da AEF."]] } }, async p => {
  await p.clica("css:nav.aef-bottom button:nth-of-type(5)"); await p.zz(500);
  p.leg("Em Marketing, abra o Acervo.");
  await p.toque("Acervo", 1.8, 900); await p.pausa(.7);
  p.leg("As fotos do Drive ficam em álbuns, por ação.");
  await p.rola("css:.aef-acv__album", .15); await p.pausa(2);
  p.leg("Lembra do nome? Use a busca.");
  await p.topo(); await p.digita("css:.aef-acv__busca input", "café", 1); await p.zz(900); await p.rola("Fotos encontradas", .15); await p.pausa(1.4);
  p.leg("Abra o álbum e toque na foto.");
  await p.quieto("css:.aef-acv__busca input", ""); await p.zz(500); await p.toque("css:.aef-acv__album", 1.6, 900); await p.toque("css:.aef-acv__foto", 1, 1200);
  p.leg("Baixe a original, em tamanho grande.");
  await p.foco("Baixar original", 2.2);
  p.leg("Tem criança? Toque em Proteger antes de postar.");
  await p.foco("Proteger", 2.6);
});
