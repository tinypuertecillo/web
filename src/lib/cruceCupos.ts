// Cruce de cupos entre Airbnb, Booking y el sitio. Funciones puras: reciben los datos ya leídos y devuelven
// lo que habría que hacer, sin escribir en ninguna parte.
// - El panel (fechas_bloqueadas) es la fuente central: dice qué Tiny ocupa cada reserva.
// - Airbnb tiene un anuncio por Tiny; Booking tiene una sola habitación con 2 cupos.
// - Cerrar noches es automático. Abrirlas nunca: solo se avisa, porque lo autoriza el dueño.
import { CABANAS, isoDeMs, msDe, type CabanaId } from "./panelUtils";

export type FilaCentral = { id: string; cabana_id: CabanaId; fecha_inicio: string; fecha_fin: string; canal: string };

export type ReservaCanal = {
  id: string;
  canal: "airbnb" | "booking";
  cabana: CabanaId | null; // Booking no dice qué Tiny es
  llegada: string;
  salida: string;
  estado: string;
  huesped: string | null;
  monto: number | null; // valor de la reserva, con IVA incluido: no se le suma nada
};

export type DiaCanal = { fecha: string; cupos: number; reservado: boolean };

export type EntradaCruce = {
  hoy: string;
  central: FilaCentral[];
  reservas: ReservaCanal[];
  airbnb: Record<CabanaId, DiaCanal[]>;
  booking: DiaCanal[];
};

export type PlanCruce = {
  agregar: { reserva: ReservaCanal; cabana: CabanaId }[];
  cerrarAirbnb: { cabana: CabanaId; fechas: string[] }[];
  bajarBooking: { fecha: string; de: number; a: number }[];
  porAbrir: { canal: "airbnb" | "booking"; cabana: CabanaId | null; fecha: string; de: number; a: number }[];
  revisar: string[];
};

const INACTIVA = /cancel|declin|denied|reject|expired|inquiry|no.?show|withdrawn/i;
const fmt = (f: string) => f.split("-").reverse().join("-");
const nombre = (c: CabanaId) => CABANAS.find((x) => x.id === c)?.label ?? c;
const seCruzan = (a1: string, a2: string, b1: string, b2: string) => a1 < b2 && a2 > b1;

export function noches(inicio: string, fin: string): string[] {
  const lista: string[] = [];
  for (let ms = msDe(inicio); ms < msDe(fin); ms += 86400000) lista.push(isoDeMs(ms));
  return lista;
}

export function planificarCruce(e: EntradaCruce): PlanCruce {
  const plan: PlanCruce = { agregar: [], cerrarAirbnb: [], bajarBooking: [], porAbrir: [], revisar: [] };
  const ids = CABANAS.map((c) => c.id);
  const central = e.central.filter((f) => f.fecha_fin > e.hoy);
  const vigentes = e.reservas.filter((r) => r.salida > e.hoy);
  const activas = vigentes.filter((r) => !INACTIVA.test(r.estado));

  // Noches ocupadas por Tiny según el panel; se van sumando las reservas nuevas
  const ocupadas = Object.fromEntries(ids.map((c) => [c, new Set<string>()])) as Record<CabanaId, Set<string>>;
  const ocupar = (c: CabanaId, ini: string, fin: string) => noches(ini, fin).forEach((n) => ocupadas[c].add(n));
  central.forEach((f) => ocupar(f.cabana_id, f.fecha_inicio, f.fecha_fin));

  // Una reserva de Booking que terminó pagando en el sitio figura como "web": se reconoce por sus fechas,
  // y cada fila del panel calza con una sola reserva.
  const usadas = new Set<string>();
  const sinCalce: ReservaCanal[] = [];
  const orden = [...activas].sort((a, b) => a.canal.localeCompare(b.canal) || a.llegada.localeCompare(b.llegada) || a.id.localeCompare(b.id));
  for (const r of orden) {
    const iguales = central.filter(
      (f) => !usadas.has(f.id) && f.fecha_inicio === r.llegada && f.fecha_fin === r.salida && (r.canal === "airbnb" ? f.cabana_id === r.cabana : f.canal !== "airbnb")
    );
    const fila = iguales.find((f) => f.canal === r.canal) ?? iguales[0];
    if (fila) usadas.add(fila.id);
    else sinCalce.push(r);
  }

  const cierreAirbnb = (c: CabanaId, n: string) => e.airbnb[c].some((d) => d.fecha === n && d.cupos === 0);
  const sinTiny = new Map<string, number>(); // reservas de Booking que no caben en ninguna Tiny
  for (const r of sinCalce) {
    const rango = `${fmt(r.llegada)} al ${fmt(r.salida)}`;
    const nombreCanal = r.canal === "airbnb" ? "Airbnb" : "Booking";
    const libre = (c: CabanaId) => noches(r.llegada, r.salida).every((n) => !ocupadas[c].has(n));
    const cambiada = central.find(
      (f) => !usadas.has(f.id) && f.canal === r.canal && (r.canal === "booking" || f.cabana_id === r.cabana) && seCruzan(f.fecha_inicio, f.fecha_fin, r.llegada, r.salida)
    );
    if (cambiada) {
      usadas.add(cambiada.id);
      ocupar(cambiada.cabana_id, r.llegada, r.salida);
      plan.revisar.push(`${nombreCanal}: la reserva del ${rango} no calza con el panel (${nombre(cambiada.cabana_id)}, ${fmt(cambiada.fecha_inicio)} al ${fmt(cambiada.fecha_fin)}). Puede haber cambiado de fechas.`);
      continue;
    }
    const destino =
      r.canal === "airbnb" ? (r.cabana && libre(r.cabana) ? r.cabana : undefined) : ids.find((c) => libre(c) && !noches(r.llegada, r.salida).some((n) => cierreAirbnb(c, n)));
    if (destino) {
      ocupar(destino, r.llegada, r.salida);
      plan.agregar.push({ reserva: r, cabana: destino });
      continue;
    }
    plan.revisar.push(`POSIBLE RESERVA DOBLE en ${nombreCanal}, ${rango}${r.cabana ? ` (${nombre(r.cabana)})` : ""}: no hay una Tiny libre todas esas noches.`);
    if (r.cabana) ocupar(r.cabana, r.llegada, r.salida);
    else noches(r.llegada, r.salida).forEach((n) => sinTiny.set(n, (sinTiny.get(n) ?? 0) + 1));
  }

  // Canceladas en el canal que siguen ocupando el panel
  for (const r of vigentes.filter((x) => INACTIVA.test(x.estado))) {
    const fila = central.find((f) => !usadas.has(f.id) && f.canal === r.canal && f.fecha_inicio === r.llegada && f.fecha_fin === r.salida && (!r.cabana || f.cabana_id === r.cabana));
    if (fila) {
      usadas.add(fila.id);
      plan.revisar.push(`Cancelada en ${r.canal === "airbnb" ? "Airbnb" : "Booking"}: ${nombre(fila.cabana_id)}, ${fmt(r.llegada)} al ${fmt(r.salida)}. Sigue ocupando el panel; bórrala ahí si corresponde.`);
    }
  }

  for (const c of ids) {
    const fechas: string[] = [];
    for (const d of e.airbnb[c]) {
      if (d.fecha < e.hoy) continue;
      if (d.cupos > 0 && ocupadas[c].has(d.fecha)) fechas.push(d.fecha);
      if (d.cupos === 0 && !d.reservado && !ocupadas[c].has(d.fecha)) plan.porAbrir.push({ canal: "airbnb", cabana: c, fecha: d.fecha, de: 0, a: 1 });
    }
    if (fechas.length) plan.cerrarAirbnb.push({ cabana: c, fechas });
  }

  // En Booking queda a la venta lo que esté libre en las dos fuentes: el panel y el calendario de Airbnb
  for (const d of e.booking) {
    if (d.fecha < e.hoy) continue;
    const libres = ids.filter((c) => !ocupadas[c].has(d.fecha) && !cierreAirbnb(c, d.fecha)).length;
    const meta = Math.max(0, libres - (sinTiny.get(d.fecha) ?? 0));
    if (meta < d.cupos) plan.bajarBooking.push({ fecha: d.fecha, de: d.cupos, a: meta });
    if (meta > d.cupos) plan.porAbrir.push({ canal: "booking", cabana: null, fecha: d.fecha, de: d.cupos, a: meta });
  }
  return plan;
}
