import crypto from "crypto";

const TOLERANCIA_SEGUNDOS = 300;

// Cabecera "t=<segundos>,v1=<hex>": HMAC-SHA256 de "<t>.<cuerpo>" con el secreto del aviso.
export function firmaValida(cuerpo: string, cabecera: string | null, secreto: string, ahora = Date.now()): boolean {
  const partes = Object.fromEntries((cabecera ?? "").split(",").map((p) => p.trim().split("=", 2) as [string, string]));
  const t = Number(partes.t);
  if (!secreto || !partes.v1 || !Number.isFinite(t) || Math.abs(ahora / 1000 - t) > TOLERANCIA_SEGUNDOS) return false;
  const esperada = Buffer.from(crypto.createHmac("sha256", secreto).update(`${partes.t}.${cuerpo}`).digest("hex"));
  const recibida = Buffer.from(partes.v1);
  return esperada.length === recibida.length && crypto.timingSafeEqual(esperada, recibida);
}
