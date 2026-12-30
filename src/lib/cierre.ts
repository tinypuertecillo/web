// Cierre de reservas: qué le falta a cada una para completar su ciclo. Funciones puras, sin acceso a la base.
// Es un control interno: no emite ni cambia documentos.
import { esFechaValida } from "./pricingCore";

export type Cierre = {
  id: string;
  canal: "web" | "airbnb" | "booking" | "otro";
  codigo: string;
  situacion: "vigente" | "cancelada" | "no_presentada";
  huesped: string;
  cabana: "naciente" | "poniente" | "ambas";
  reservado_el: string | null;
  llegada: string;
  salida: string;
  monto: number | null;
  medio_pago: "airbnb" | "flow" | "transferencia" | "otro" | null;
  pagado_el: string | null;
  boleta_folio: string | null;
  boleta_fecha: string | null;
  boleta_monto: number | null;
  comision: number | null;
  doc_numero: string | null;
  doc_fecha: string | null;
  doc_monto: number | null;
  doc_total: number | null;
  doc_respaldo: "sii" | "archivo" | null;
  comision_pagada_el: string | null;
  comision_cargo: string | null;
  flow_comision: number | null;
  flow_documento: string | null;
  banco_monto: number | null;
  banco_fecha: string | null;
  notas: string | null;
  cerrada_el: string | null;
};

export type DatosCierre = Omit<Cierre, "id" | "cerrada_el">;
export type Paso = { id: "pago" | "boleta" | "banco" | "factura" | "comision"; titulo: string; ok: boolean; detalle: string };
export type EstadoCierre = "cerrada" | "lista" | "falta";

// Los canales redondean cada uno por su lado: hasta aquí es redondeo y se anota, no se traba el cierre.
export const REDONDEO_MAX = 10;

const pesos = (n: number) => "$" + Math.round(n).toLocaleString("es-CL");
const fecha = (f: string) => f.split("-").reverse().join("-");
export const esDeCanal = (c: Pick<Cierre, "canal">) => c.canal === "airbnb" || c.canal === "booking";

// Lo que debe llegar al banco. Airbnb y Flow descuentan antes de depositar; Booking se paga aparte.
export function abonoEsperado(c: Cierre): number | null {
  if (c.monto === null) return null;
  if (c.canal === "airbnb") return c.comision === null ? null : c.monto - c.comision;
  if (c.medio_pago === "flow") return c.flow_comision === null ? null : c.monto - c.flow_comision;
  return c.monto;
}

function pasoPago(c: Cierre): Paso {
  const falta = c.monto === null ? "Falta el monto" : !c.medio_pago ? "Falta el medio de pago" : !c.pagado_el ? "Falta la fecha de pago" : "";
  return { id: "pago", titulo: "Pago del huésped", ok: !falta, detalle: falta || `${pesos(c.monto!)} el ${fecha(c.pagado_el!)}` };
}

function pasoBoleta(c: Cierre): Paso {
  const base = { id: "boleta" as const, titulo: "Boleta" };
  if (!c.boleta_folio) return { ...base, ok: false, detalle: "Falta el folio" };
  if (c.boleta_monto === null) return { ...base, ok: false, detalle: "Falta el monto de la boleta" };
  if (c.monto === null) return { ...base, ok: false, detalle: "Falta el pago para comparar" };
  const dif = c.boleta_monto - c.monto;
  return { ...base, ok: dif === 0, detalle: dif === 0 ? `Folio ${c.boleta_folio}, ${pesos(c.boleta_monto)}` : `La boleta tiene ${pesos(Math.abs(dif))} ${dif > 0 ? "más" : "menos"} que el pago` };
}

function pasoBanco(c: Cierre): Paso {
  const base = { id: "banco" as const, titulo: "Abono en el banco" };
  if (c.banco_monto === null || !c.banco_fecha) return { ...base, ok: false, detalle: "Falta el abono" };
  const esperado = abonoEsperado(c);
  if (esperado === null) return { ...base, ok: false, detalle: c.monto === null ? "Falta el pago para comparar" : "Falta la comisión para comparar" };
  const dif = c.banco_monto - esperado;
  return { ...base, ok: dif === 0, detalle: dif === 0 ? `${pesos(c.banco_monto)} el ${fecha(c.banco_fecha)}` : `Llegaron ${pesos(Math.abs(dif))} ${dif > 0 ? "de más" : "de menos"}` };
}

function pasoFactura(c: Cierre, todas: Cierre[]): Paso {
  const base = { id: "factura" as const, titulo: "Factura exenta del canal" };
  if (!c.doc_numero) return { ...base, ok: false, detalle: "Falta el número" };
  if (c.comision === null || c.doc_monto === null) return { ...base, ok: false, detalle: "Falta la comisión o el monto de la factura" };
  const dif = c.doc_monto - c.comision;
  if (Math.abs(dif) > REDONDEO_MAX) return { ...base, ok: false, detalle: `La factura tiene ${pesos(Math.abs(dif))} ${dif > 0 ? "más" : "menos"} que la comisión` };
  if (c.doc_total === null) return { ...base, ok: false, detalle: "Falta el total de la factura" };
  // Booking factura el mes completo: la suma de sus reservas debe dar el total
  const suma = todas.filter((x) => x.canal === c.canal && x.doc_numero === c.doc_numero).reduce((s, x) => s + (x.doc_monto ?? 0), 0);
  if (suma !== c.doc_total) return { ...base, ok: false, detalle: `Sus reservas suman ${pesos(suma)} y la factura es de ${pesos(c.doc_total)}` };
  if (!c.doc_respaldo) return { ...base, ok: false, detalle: "Falta guardar el respaldo" };
  return { ...base, ok: true, detalle: `${pesos(c.doc_monto)}${dif ? `, ${pesos(Math.abs(dif))} de redondeo` : ""}` };
}

function pasoComision(c: Cierre, banco: Paso): Paso {
  const base = { id: "comision" as const, titulo: "Comisión pagada" };
  if (c.canal === "airbnb") return { ...base, ok: banco.ok, detalle: banco.ok ? "Airbnb la descontó del pago" : "Se confirma con el abono en el banco" };
  if (!c.comision_pagada_el) return { ...base, ok: false, detalle: "Falta la fecha en que se pagó" };
  if (!c.comision_cargo) return { ...base, ok: false, detalle: "Falta ubicar el cargo en la cuenta" };
  return { ...base, ok: true, detalle: `Pagada el ${fecha(c.comision_pagada_el)}` };
}

// Una reserva del sitio termina con el banco; la de un canal, cuando su comisión queda pagada.
export function pasosDe(c: Cierre, todas: Cierre[]): Paso[] {
  if (c.situacion !== "vigente") return [];
  const banco = pasoBanco(c);
  const pasos = [pasoPago(c), pasoBoleta(c), banco];
  return esDeCanal(c) ? [...pasos, pasoFactura(c, todas), pasoComision(c, banco)] : pasos;
}

// Lo que impide cerrarla, en texto. Vacío = se puede cerrar.
export function pendientesDe(c: Cierre, todas: Cierre[]): string[] {
  if (c.situacion !== "vigente") return c.notas ? [] : ["Falta anotar el motivo en Notas"];
  return pasosDe(c, todas).filter((p) => !p.ok).map((p) => `${p.titulo}: ${p.detalle.charAt(0).toLowerCase()}${p.detalle.slice(1)}`);
}

export const estadoDe = (c: Cierre, todas: Cierre[]): EstadoCierre => (c.cerrada_el ? "cerrada" : pendientesDe(c, todas).length === 0 ? "lista" : "falta");

const OPCIONES = {
  canal: ["web", "airbnb", "booking", "otro"],
  situacion: ["vigente", "cancelada", "no_presentada"],
  cabana: ["naciente", "poniente", "ambas"],
  medio_pago: ["airbnb", "flow", "transferencia", "otro"],
  doc_respaldo: ["sii", "archivo"],
} as const;
const OBLIGATORIOS: Record<string, string> = { canal: "Elige el canal", codigo: "Escribe el número de reserva", situacion: "Elige la situación", huesped: "Escribe el nombre del huésped", cabana: "Elige la Tiny", llegada: "Elige la llegada", salida: "Elige la salida" };
const FECHAS = ["reservado_el", "llegada", "salida", "pagado_el", "boleta_fecha", "doc_fecha", "comision_pagada_el", "banco_fecha"];
const MONTOS = ["monto", "boleta_monto", "comision", "doc_monto", "doc_total", "flow_comision", "banco_monto"];
const TEXTOS: Record<string, number> = { codigo: 60, huesped: 120, boleta_folio: 40, doc_numero: 80, comision_cargo: 200, flow_documento: 80, notas: 1000 };
export const CAMPOS_CIERRE = [...Object.keys(OPCIONES), ...FECHAS, ...MONTOS, ...Object.keys(TEXTOS)];

// Revisa lo que llega del formulario. Vacío = sin dato (null).
export function leerDatosCierre(body: Record<string, unknown>): { datos: DatosCierre } | { error: string } {
  const datos: Record<string, string | number | null> = {};
  for (const campo of CAMPOS_CIERRE) {
    const crudo = body[campo];
    const v = crudo === null || crudo === undefined ? "" : String(crudo).trim();
    if (v === "") {
      if (OBLIGATORIOS[campo]) return { error: OBLIGATORIOS[campo] };
      datos[campo] = null;
    } else if (campo in OPCIONES) {
      if (!(OPCIONES[campo as keyof typeof OPCIONES] as readonly string[]).includes(v)) return { error: OBLIGATORIOS[campo] ?? "Hay una opción que no es válida" };
      datos[campo] = v;
    } else if (FECHAS.includes(campo)) {
      if (!esFechaValida(v)) return { error: "Hay una fecha que no es válida" };
      datos[campo] = v;
    } else if (MONTOS.includes(campo)) {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0 || n > 100000000) return { error: "Los montos van en pesos, sin puntos ni decimales" };
      datos[campo] = n;
    } else {
      datos[campo] = v.slice(0, TEXTOS[campo]);
    }
  }
  if (String(datos.salida) <= String(datos.llegada)) return { error: "La salida debe ser posterior a la llegada" };
  return { datos: datos as unknown as DatosCierre };
}
