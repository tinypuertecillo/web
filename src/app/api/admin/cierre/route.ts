import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { isValidSessionToken, ADMIN_COOKIE_NAME } from "@/lib/adminAuth";
import { leerDatosCierre, pendientesDe, type Cierre } from "@/lib/cierre";

export const dynamic = "force-dynamic";

const TABLA = "cierre_reservas";
const sinSesion = (req: NextRequest) => !isValidSessionToken(req.cookies.get(ADMIN_COOKIE_NAME)?.value);
const responder = (error: string, status: number) => NextResponse.json({ error }, { status });

function fallo(err: { message: string; code?: string }, texto: string) {
  console.error(`[admin/cierre] ${err.message}`);
  if (err.code === "PGRST205" || err.code === "42P01") return responder("Falta crear la tabla del cierre en la base de datos (script supabase_cierre_reservas.sql).", 500);
  if (err.code === "23505") return responder("Esa reserva ya está en el cierre.", 409);
  return responder(texto, 500);
}

const leerTodas = () => supabaseAdmin.from(TABLA).select("*").order("llegada", { ascending: false }).order("codigo").limit(1000);

export async function GET(req: NextRequest) {
  if (sinSesion(req)) return responder("No autorizado", 401);
  const { data, error } = await leerTodas();
  if (error) return fallo(error, "No se pudo cargar el cierre. Intenta de nuevo.");
  return NextResponse.json({ cierres: data ?? [] });
}

export async function POST(req: NextRequest) {
  if (sinSesion(req)) return responder("No autorizado", 401);
  const r = leerDatosCierre(await req.json().catch(() => ({})));
  if ("error" in r) return responder(r.error, 400);
  const { data, error } = await supabaseAdmin.from(TABLA).insert(r.datos).select().single();
  if (error) return fallo(error, "No se pudo agregar la reserva. Intenta de nuevo.");
  return NextResponse.json({ cierre: data });
}

// accion: "cerrar" | "reabrir" | (sin acción) guardar los datos. Una reserva cerrada no se edita sin reabrirla.
export async function PATCH(req: NextRequest) {
  if (sinSesion(req)) return responder("No autorizado", 401);
  const body = await req.json().catch(() => ({}));
  const { data, error } = await leerTodas();
  if (error) return fallo(error, "No se pudo revisar la reserva. Intenta de nuevo.");
  const todas = (data ?? []) as Cierre[];
  const actual = todas.find((c) => c.id === body.id);
  if (!actual) return responder("Esa reserva ya no está en el cierre.", 404);

  let cambio: Record<string, unknown>;
  if (body.accion === "reabrir") {
    cambio = { cerrada_el: null };
  } else if (actual.cerrada_el) {
    return responder("La reserva está cerrada. Reábrela para cambiarla.", 409);
  } else if (body.accion === "cerrar") {
    const faltan = pendientesDe(actual, todas);
    if (faltan.length > 0) return responder(`Todavía no se puede cerrar. ${faltan[0]}.`, 409);
    cambio = { cerrada_el: new Date().toISOString() };
  } else {
    const r = leerDatosCierre(body);
    if ("error" in r) return responder(r.error, 400);
    cambio = r.datos;
  }

  const res = await supabaseAdmin.from(TABLA).update(cambio).eq("id", actual.id).select().single();
  if (res.error) return fallo(res.error, "No se pudo guardar. Intenta de nuevo.");
  return NextResponse.json({ cierre: res.data });
}
