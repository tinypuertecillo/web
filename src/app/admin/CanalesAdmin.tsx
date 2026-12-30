'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { nombreCabana, plural, rangoFechas, sumarDias } from '@/lib/panelUtils';
import type { ResultadoCruce } from '@/lib/ejecutarCruce';
import { Cabecera } from './ui';

type Respuesta = { datos?: ResultadoCruce; error?: string };

async function leerCruce(): Promise<Respuesta> {
  try {
    const res = await fetch('/api/admin/cruce');
    const j = await res.json().catch(() => ({}));
    return res.ok ? { datos: j } : { error: j.error || 'No se pudo revisar.' };
  } catch {
    return { error: 'No se pudo conectar. Intenta de nuevo.' };
  }
}

// Junta noches seguidas: ["01","02","05"] -> [[01, 03], [05, 06]] (la segunda fecha es la salida)
function tramos(fechas: string[]): [string, string][] {
  const lista: [string, string][] = [];
  for (const f of [...fechas].sort()) {
    const ultimo = lista[lista.length - 1];
    if (ultimo && ultimo[1] === f) ultimo[1] = sumarDias(f, 1);
    else lista.push([f, sumarDias(f, 1)]);
  }
  return lista;
}
const enTexto = (fechas: string[]) => tramos(fechas).map(([a, b]) => rangoFechas(a, b)).join(' · ');

function Bloque({ titulo, ayuda, lineas, vacio }: { titulo: string; ayuda: string; lineas: string[]; vacio: string }) {
  return (
    <section className="panel">
      <h2>{titulo}</h2>
      <p className="sub">{ayuda}</p>
      {lineas.length === 0 ? <p style={{ marginTop: 14 }}>{vacio}</p> : (
        <ul style={{ marginTop: 14, display: 'grid', gap: 10 }}>{lineas.map((l) => <li key={l}>{l}</li>)}</ul>
      )}
    </section>
  );
}

// Canales: qué haría el cruce de cupos entre el sitio, Airbnb y Booking. Esta pantalla solo muestra.
export default function CanalesAdmin() {
  const [r, setR] = useState<Respuesta | null>(null);
  useEffect(() => {
    let cancelado = false;
    leerCruce().then((x) => { if (!cancelado) setR(x); });
    return () => { cancelado = true; };
  }, []);
  const revisar = useCallback(() => {
    setR(null);
    leerCruce().then(setR);
  }, []);

  const d = r?.datos;
  const cierres = d ? [
    ...d.plan.cerrarAirbnb.map((c) => `Airbnb ${nombreCabana(c.cabana)}: cerrar ${enTexto(c.fechas)}`),
    ...[...new Set(d.plan.bajarBooking.map((b) => b.a))].map((a) => `Booking: dejar ${plural(a, 'cupo', 'cupos')} del ${enTexto(d.plan.bajarBooking.filter((b) => b.a === a).map((b) => b.fecha))}`),
  ] : [];
  const abrir = d ? [
    ...(['naciente', 'poniente'] as const).map((c) => ({ c, f: d.plan.porAbrir.filter((p) => p.cabana === c).map((p) => p.fecha) })).filter((x) => x.f.length).map((x) => `Airbnb ${nombreCabana(x.c)}: ${enTexto(x.f)}`),
    ...[...new Set(d.plan.porAbrir.filter((p) => p.canal === 'booking').map((p) => p.a))].map((a) => `Booking, ${plural(a, 'cupo', 'cupos')}: ${enTexto(d.plan.porAbrir.filter((p) => p.canal === 'booking' && p.a === a).map((p) => p.fecha))}`),
  ] : [];

  return (
    <>
      <Cabecera titulo="Canales" ayuda="Cupos cruzados entre tu sitio, Airbnb y Booking.">
        <button type="button" className="btn" onClick={revisar} disabled={!r}>{r ? 'Revisar ahora' : 'Revisando…'}</button>
      </Cabecera>
      {!r && <p role="status">Leyendo Airbnb y Booking…</p>}
      {r?.error && <div className="alert bad" role="alert"><b>{r.error}</b></div>}
      {d && (
        <div style={{ display: 'grid', gap: 20, gridTemplateColumns: 'minmax(0, 1fr)' }}>
          <div className="alert" role="status">
            <b>{d.activo ? 'Cruce activo' : 'Modo simulación'}</b>
            <span>{d.activo ? 'Las noches se cierran solas en los otros canales. Abrir noches siempre lo decides tú.' : 'Esto es lo que haría. No se cambia nada en Airbnb, Booking ni el panel.'}</span>
          </div>
          {[...d.plan.revisar, ...d.errores].map((x) => <div key={x} className="alert bad" role="alert"><b>{x}</b></div>)}
          <div style={{ display: 'grid', gap: 20, gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))' }}>
            <Bloque titulo="Reservas por anotar" ayuda="Están en Airbnb o Booking y faltan en el panel." vacio="Ninguna: el panel está al día."
              lineas={d.plan.agregar.map((a) => `${a.reserva.canal === 'airbnb' ? 'Airbnb' : 'Booking'} · ${nombreCabana(a.cabana)} · ${rangoFechas(a.reserva.llegada, a.reserva.salida)} · ${a.reserva.huesped ?? 'Sin nombre'}`)} />
            <Bloque titulo="Noches por cerrar" ayuda="Ya están ocupadas y siguen a la venta en otro canal." vacio="Ninguna: los canales coinciden." lineas={cierres} />
            <Bloque titulo="Noches que podrías abrir" ayuda="Están libres pero cerradas. No se abren solas." vacio="Ninguna." lineas={abrir} />
          </div>
        </div>
      )}
    </>
  );
}
