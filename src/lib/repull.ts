// Conexión con Repull (Airbnb y Booking). Solo servidor.
import type { CabanaId } from "./panelUtils";
import type { DiaCanal, ReservaCanal } from "./cruceCupos";

const API = "https://api.repull.dev/v1";

// Identificadores de los anuncios en Repull (no son valores de negocio ni claves)
export const ANUNCIO_AIRBNB: Record<CabanaId, string> = { naciente: "56279", poniente: "56280" };
export const ANUNCIO_BOOKING = "56426";

async function llamar(metodo: "GET" | "PUT", ruta: string, cuerpo?: unknown) {
  const clave = process.env.REPULL_API_KEY;
  if (!clave) throw new Error("Falta la variable de entorno REPULL_API_KEY");
  const res = await fetch(API + ruta, {
    method: metodo,
    headers: { Authorization: `Bearer ${clave}`, "Content-Type": "application/json" },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    cache: "no-store",
    signal: AbortSignal.timeout(25000),
  });
  const datos = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Repull respondió ${res.status} (${datos?.error?.code ?? "sin código"}) en ${metodo} ${ruta.split("?")[0]}`);
  return datos;
}

type DiaRepull = { date: string; available: boolean; availableUnits: number | null; availabilityType: string };

export async function leerCalendario(anuncio: string, desde: string, hasta: string): Promise<DiaCanal[]> {
  const j = await llamar("GET", `/availability/${anuncio}?from=${desde}&to=${hasta}`);
  const dias = (j.days ?? j.data) as DiaRepull[] | undefined;
  if (!Array.isArray(dias) || dias.length === 0) throw new Error(`Repull no entregó el calendario del anuncio ${anuncio}`);
  return dias.map((d) => ({
    fecha: d.date,
    cupos: d.available && d.availabilityType === "available" ? (d.availableUnits ?? 1) : 0,
    reservado: d.availabilityType === "booked",
  }));
}

export async function leerReservas(salidaDespuesDe: string): Promise<ReservaCanal[]> {
  const lista: ReservaCanal[] = [];
  let cursor = "";
  for (let pagina = 0; pagina < 10; pagina++) {
    const j = await llamar("GET", `/reservations?check_out_after=${salidaDespuesDe}&limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
    if (!Array.isArray(j.data)) throw new Error("Repull no entregó las reservas");
    for (const r of j.data) {
      const anuncio = String(r.listingId);
      const cabana = (Object.keys(ANUNCIO_AIRBNB) as CabanaId[]).find((c) => ANUNCIO_AIRBNB[c] === anuncio) ?? null;
      if (!cabana && anuncio !== ANUNCIO_BOOKING) continue;
      const monto = Number(r.totalPrice);
      lista.push({
        id: String(r.id),
        canal: cabana ? "airbnb" : "booking",
        cabana,
        llegada: String(r.checkIn).slice(0, 10),
        salida: String(r.checkOut).slice(0, 10),
        estado: String(r.status),
        huesped: [r.primaryGuest?.firstName, r.primaryGuest?.lastName].filter(Boolean).join(" ") || null,
        monto: r.totalPrice != null && Number.isFinite(monto) && r.currency === "CLP" ? monto : null,
      });
    }
    if (!j.pagination?.hasMore) return lista;
    cursor = j.pagination.nextCursor;
  }
  throw new Error("Repull entregó más páginas de reservas de las esperadas");
}

export const cerrarNochesAirbnb = (cabana: CabanaId, fechas: string[]) =>
  llamar("PUT", `/availability/${ANUNCIO_AIRBNB[cabana]}`, { dates: fechas, available: false, channels: ["airbnb"] });

export function fijarCuposBooking(cambios: { fecha: string; a: number }[]) {
  const porCupo = new Map<number, string[]>();
  for (const c of cambios) porCupo.set(c.a, [...(porCupo.get(c.a) ?? []), c.fecha]);
  const operations = [...porCupo].map(([cupos, dates]) => ({ dates, available: cupos > 0, availableUnits: cupos }));
  return llamar("PUT", `/availability/${ANUNCIO_BOOKING}`, { operations });
}
