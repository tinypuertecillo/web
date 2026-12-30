import crypto from "crypto";
import { supabaseAdmin } from "./supabaseAdmin";
import { hoyChile, sumarDias } from "./panelUtils";
import { planificarCruce, type FilaCentral, type PlanCruce } from "./cruceCupos";
import { ANUNCIO_AIRBNB, ANUNCIO_BOOKING, cerrarNochesAirbnb, fijarCuposBooking, leerCalendario, leerReservas } from "./repull";

const DIAS = 364;

// Mientras la variable no diga exactamente "activo", el cruce solo muestra lo que haría.
export const cruceActivo = () => process.env.REPULL_CRUCE === "activo";

// Identificador fijo por reserva: si dos avisos llegan juntos, la base rechaza el duplicado.
function idFila(reservaId: string) {
  const h = crypto.createHash("sha256").update(`repull:${reservaId}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export type ResultadoCruce = { activo: boolean; aplicado: boolean; plan: PlanCruce; errores: string[] };

export async function ejecutarCruce({ soloVer = false } = {}): Promise<ResultadoCruce> {
  const hoy = hoyChile();
  const hasta = sumarDias(hoy, DIAS);
  // Si falla una lectura se detiene todo: nunca se decide con datos a medias
  const [central, reservas, naciente, poniente, booking] = await Promise.all([
    supabaseAdmin.from("fechas_bloqueadas").select("id, cabana_id, fecha_inicio, fecha_fin, canal").gt("fecha_fin", hoy),
    leerReservas(sumarDias(hoy, -1)),
    leerCalendario(ANUNCIO_AIRBNB.naciente, hoy, hasta),
    leerCalendario(ANUNCIO_AIRBNB.poniente, hoy, hasta),
    leerCalendario(ANUNCIO_BOOKING, hoy, hasta),
  ]);
  if (central.error) throw new Error(`No se pudo leer el panel: ${central.error.message}`);

  const plan = planificarCruce({ hoy, central: (central.data ?? []) as FilaCentral[], reservas, airbnb: { naciente, poniente }, booking });
  const errores: string[] = [];
  const aplicar = cruceActivo() && !soloVer;
  if (aplicar) {
    const intentar = async (que: string, f: () => Promise<unknown>) => {
      try {
        await f();
      } catch (err) {
        errores.push(`${que}: ${err instanceof Error ? err.message : "error"}`);
      }
    };
    // Primero se cierran las noches (lo urgente); después se anota la reserva en el panel
    await Promise.all([
      ...plan.cerrarAirbnb.map((c) => intentar(`Cerrar Airbnb ${c.cabana}`, () => cerrarNochesAirbnb(c.cabana, c.fechas))),
      ...(plan.bajarBooking.length ? [intentar("Bajar cupos en Booking", () => fijarCuposBooking(plan.bajarBooking))] : []),
    ]);
    for (const { reserva: r, cabana } of plan.agregar) {
      await intentar("Anotar en el panel", async () => {
        const { error } = await supabaseAdmin.from("fechas_bloqueadas").insert({
          id: idFila(r.id),
          cabana_id: cabana,
          fecha_inicio: r.llegada,
          fecha_fin: r.salida,
          canal: r.canal,
          huesped_nombre: r.huesped,
          precio_total: r.monto === null ? null : Math.round(r.monto),
          notas: "Agregada automáticamente",
        });
        if (error && error.code !== "23505") throw new Error(error.message);
      });
    }
  }
  for (const r of plan.revisar) console.error(`[cruce] Revisar: ${r}`);
  for (const x of errores) console.error(`[cruce] ${x}`);
  return { activo: cruceActivo(), aplicado: aplicar, plan, errores };
}

// Para llamar después de una reserva web o un cambio en el panel: nunca interrumpe lo que se estaba haciendo.
export async function cruzarSiActivo() {
  if (!cruceActivo()) return;
  try {
    await ejecutarCruce();
  } catch (err) {
    console.error(`[cruce] ${err instanceof Error ? err.message : "error"}`);
  }
}
