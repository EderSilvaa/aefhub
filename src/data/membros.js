import { supabase } from "@/lib/supabase";
import { buildManagedUser, normalizeEmail } from "@/lib/access";

// The membros table (Supabase) in the shape the screens already use for users.
function fromRow(row) {
  return buildManagedUser({
    id: row.id,
    name: row.nome,
    email: row.email,
    profileId: row.perfil,
    position: row.cargo || "",
    department: row.area || "",
    phone: row.telefone || "",
    city: row.cidade || "",
    active: row.ativo,
    allowedModules: row.modulos,
    createdAt: row.criado_em,
    noAmorDesde: row.no_amor_desde,
    fotoUrl: row.foto_url || null,
    aniversario: row.aniversario || null,
    aprovaOrcamento: !!row.aprova_orcamento,
    vistoEm: row.visto_em || null,
  });
}

function toRow(user) {
  return {
    email: normalizeEmail(user.email),
    nome: user.name.trim(),
    perfil: user.profileId,
    modulos: user.allowedModules,
    cargo: user.position?.trim() || null,
    area: user.department?.trim() || null,
    telefone: user.phone?.trim() || null,
    cidade: user.city?.trim() || null,
    ativo: user.active !== false,
    aprova_orcamento: !!user.aprovaOrcamento,
  };
}

export async function listMembers() {
  const { data, error } = await supabase.from("membros").select("*").order("nome");
  if (error) throw error;
  return data.map(fromRow);
}

export async function saveMember(draft) {
  const row = toRow(draft);
  const query = draft.id
    ? supabase.from("membros").update(row).eq("id", draft.id)
    : supabase.from("membros").insert(row);
  const { data, error } = await query.select().single();
  if (error) throw error;
  return fromRow(data);
}

export async function setMemberActive(id, ativo) {
  const { data, error } = await supabase.from("membros").update({ ativo }).eq("id", id).select().single();
  if (error) throw error;
  return fromRow(data);
}

export function memberErrorMessage(error) {
  if (error?.code === "23505") return "Já existe um membro com este e-mail.";
  // row level security refuses writes from profiles other than Super Admin and RH
  if (error?.code === "42501" || error?.code === "PGRST116") return "Seu perfil não pode alterar membros.";
  if (error?.code === "23514") return "Perfil inválido para este membro.";
  return "Não foi possível salvar no banco. Tente de novo.";
}

// The signed-in organizer sets the day they joined Amor em Foco (only that field).
export async function definirEntrada(dataISO) {
  const { error } = await supabase.rpc("definir_entrada", { p_data: dataISO || null });
  if (error) throw error;
  return dataISO || null;
}

// The signed-in member sets their own birthday, day and month only ("MM-DD").
export async function definirAniversario(mmdd) {
  const { error } = await supabase.rpc("definir_aniversario", { p_aniversario: mmdd || null });
  if (error) throw error;
  return mmdd || null;
}

// "3 anos", "1 ano", "Primeiro ano" from a yyyy-mm-dd date; null when not set.
export function tempoDeCasa(dataISO, hoje = new Date()) {
  if (!dataISO) return null;
  const [y, m, d] = dataISO.split("-").map(Number);
  let anos = hoje.getFullYear() - y;
  if (hoje.getMonth() + 1 < m || (hoje.getMonth() + 1 === m && hoje.getDate() < d)) anos--;
  if (anos < 1) return "Primeiro ano";
  return anos === 1 ? "1 ano" : `${anos} anos`;
}

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export function desdeLabel(dataISO) {
  if (!dataISO) return "";
  const [y, m] = dataISO.split("-").map(Number);
  return `${MESES[m - 1]}/${y}`;
}

// ─── Profile photo ───────────────────────────────────────────────────────────
// a square, small enough for an avatar, as JPEG. "corte" is the part the person chose
// (x, y and size in the image's own pixels); without it, the centered square.
async function fotoQuadrada(file, corte, lado = 400) {
  if (!file.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem.");
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("Não foi possível ler a imagem."); });
  const menor = Math.min(bitmap.width, bitmap.height);
  const c = corte || { x: (bitmap.width - menor) / 2, y: (bitmap.height - menor) / 2, tamanho: menor };
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.round(Math.min(lado, c.tamanho));
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, c.x, c.y, c.tamanho, c.tamanho, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error("Não foi possível ler a imagem."))), "image/jpeg", 0.88);
  });
}

const FOTOS = "membros-fotos";
const caminhoDaUrl = url => (url && url.includes(`/${FOTOS}/`) ? decodeURIComponent(url.split(`/${FOTOS}/`)[1].split("?")[0]) : null);

// Sends the signed-in member's new photo and returns its address (a data URL in demo mode).
export async function trocarMinhaFoto(user, file, corte) {
  const blob = await fotoQuadrada(file, corte);
  if (!supabase) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("Não foi possível ler a imagem."));
      reader.readAsDataURL(blob);
    });
  }
  const path = `${user.id}/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from(FOTOS).upload(path, blob, { contentType: "image/jpeg" });
  if (error) throw error;
  const url = supabase.storage.from(FOTOS).getPublicUrl(path).data.publicUrl;
  const { error: rpcError } = await supabase.rpc("definir_minha_foto", { p_url: url });
  if (rpcError) {
    await supabase.storage.from(FOTOS).remove([path]);
    throw rpcError;
  }
  const antiga = caminhoDaUrl(user.fotoUrl);
  if (antiga) await supabase.storage.from(FOTOS).remove([antiga]);
  return url;
}

export async function removerMinhaFoto(user) {
  if (!supabase) return;
  const { error } = await supabase.rpc("definir_minha_foto", { p_url: null });
  if (error) throw error;
  const antiga = caminhoDaUrl(user.fotoUrl);
  if (antiga) await supabase.storage.from(FOTOS).remove([antiga]);
}

// The signed-in member updates their own phone and city (the e-mail stays with the admins).
export async function atualizarMeuContato({ telefone, cidade }) {
  const { error } = await supabase.rpc("atualizar_meu_contato", { p_telefone: telefone || "", p_cidade: cidade || "" });
  if (error) throw error;
}
