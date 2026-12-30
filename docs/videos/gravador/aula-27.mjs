import fs from "node:fs";
import { aula, D } from "./aula.mjs";
fs.writeFileSync(`${D}/Manual do Voluntário.pdf`, "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 400]>>endobj\ntrailer<</Root 1 0 R>>\n%" + " ".repeat(186000));
await aula({ n: 27, titulo: "Guardar documentos e pedir leitura", usuario: "Helena Prado" }, async p => {
  await p.clica("css:nav.aef-bottom button:nth-of-type(6)"); await p.zz(700);
  p.leg("Em Documentos, toque em Novo documento.");
  await p.toque("Novo documento", 1.9, 700);
  p.leg("Escolha a categoria antes do arquivo.");
  await p.valor("css:#jur-up-cat", "regimentos", 1);
  p.leg("Todo mundo precisa ler? Marque Leitura obrigatória.");
  await p.toque("css:.aef-jur__toggle", 1.9, 400);
  p.leg("Agora escolha o arquivo.");
  await p.foco("css:.aef-jur__drop", 1.6); await p.arquivo(".aef-jur__drop input", `${D}/Manual do Voluntário.pdf`); await p.zz(1500);
  p.leg("Ele entra na lista e mostra quem já confirmou.");
  await p.rola("Manual do Voluntário", .3); await p.pausa(2.4);
  p.leg("Nos três pontos: fixar, editar e nova versão.");
  await p.toque('css:.aef-jur__mais[aria-label*="Manual"]', 1.8, 600); await p.pausa(1.8); await p.toque("Fixar", .8, 900); await p.rola("css:.aef-jur__doc", .3); await p.pausa(1.6);
});
