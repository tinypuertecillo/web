'use client';

import React, { useMemo, useState } from 'react';
import { dentroDeRetencion, etiquetaCanal, fechaCompleta, msDe, nombreCabana, plural, rangoCorto, type Bloqueo, type CabanaId, type ReservaPanel } from '@/lib/panelUtils';
import type { Cierre } from '@/lib/cierre';
import type { DatosPanel } from './useDatosPanel';
import { Cabecera, Chip, fmtCLP } from './ui';

type Situacion = 'pagada' | 'pendiente' | 'sin_pagar' | 'rechazada';
type Filtro = 'reservas' | 'web' | 'otros' | 'intentos';

// Una fila de la lista: reserva hecha en la web, reserva manual (Airbnb, Booking, otro) que se ingresó en Calendario, o una que solo está en Cierre.
type Fila = {
  id: string;
  ids: string[]; // registros que reúne la fila: uno, los intentos de la misma persona, o las dos Tiny de una misma estadía
  partes: ReservaPanel[]; // si reservó las dos Tiny en las mismas fechas: el pago de cada una
  origen: 'web' | 'manual' | 'cierre';
  cabana_id: string;
  fecha_inicio: string;
  fecha_fin: string;
  noches: number;
  nombre: string | null;
  tel: string | null;
  email: string | null;
  canal: string;
  notas: string | null;
  pers: string;
  total: number | null;
  raw: Bloqueo | null;
  sit: Situacion | null;
  web: ReservaPanel | null;
  despues: string | null; // si quien no terminó el pago igual reservó, por dónde lo hizo
};

const DIA = 86400000;

const ETIQUETA: Record<Situacion, { texto: string; clase: string }> = {
  pagada: { texto: 'Pagada', clase: 'ok' },
  pendiente: { texto: 'Pagando ahora', clase: 'wait' },
  sin_pagar: { texto: 'No se pagó', clase: 'no' },
  rechazada: { texto: 'Rechazada', clase: 'bad' },
};

const FILTROS: { id: Filtro; titulo: string; ayuda: string; vacio: string }[] = [
  { id: 'reservas', titulo: 'Reservas', ayuda: 'Solo las confirmadas: pagadas en la web, Airbnb, Booking y otros canales.', vacio: 'Todavía no hay reservas confirmadas.' },
  { id: 'web', titulo: 'Pagadas en la web', ayuda: 'Reservas hechas y pagadas en tu página.', vacio: 'Todavía no hay reservas pagadas en la web.' },
  { id: 'otros', titulo: 'Airbnb, Booking y otros', ayuda: 'Las que ingresaste en Calendario o en Cierre.', vacio: 'No hay reservas de otros canales.' },
  { id: 'intentos', titulo: 'Intentos sin pagar', ayuda: 'No son reservas: personas que empezaron a pagar en la web y no terminaron. No ocupan fechas.', vacio: 'No hay intentos sin pagar.' },
];

const esIntento = (x: Fila) => x.origen === 'web' && x.sit !== 'pagada';
const celular = (t: string | null) => (t ?? '').replace(/\D/g, '').slice(-9);
const correo = (e: string | null) => (e ?? '').trim().toLowerCase();
const mismaPersona = (a: Fila, b: Fila) =>
  (!!celular(a.tel) && celular(a.tel) === celular(b.tel)) || (!!correo(a.email) && correo(a.email) === correo(b.email));

// Junta en una fila los intentos de la misma persona por la misma Tiny y fechas (queda el más reciente),
// y marca si esa persona terminó reservando por algún canal en esas fechas.
function agruparIntentos(intentos: Fila[], confirmadas: Fila[]): Fila[] {
  const recientes = [...intentos].sort((a, b) => (b.web?.created_at ?? '').localeCompare(a.web?.created_at ?? ''));
  const grupos: Fila[] = [];
  for (const x of recientes) {
    const g = grupos.find((y) => y.cabana_id === x.cabana_id && y.fecha_inicio === x.fecha_inicio && y.fecha_fin === x.fecha_fin && mismaPersona(x, y));
    if (g) {
      g.ids.push(x.id);
      continue;
    }
    const final = confirmadas.find((c) => mismaPersona(c, x) && c.fecha_inicio < x.fecha_fin && c.fecha_fin > x.fecha_inicio);
    grupos.push({ ...x, ids: [x.id], despues: final ? (final.origen === 'web' ? 'la web' : etiquetaCanal(final.canal)) : null });
  }
  return grupos;
}

// Quien paga las dos Tiny para las mismas fechas hace dos pagos: se muestran como una sola reserva, con el total sumado.
function unirTinys(pagadas: Fila[]): Fila[] {
  const filas: Fila[] = [];
  for (const x of pagadas) {
    const i = filas.findIndex((y) => y.fecha_inicio === x.fecha_inicio && y.fecha_fin === x.fecha_fin && mismaPersona(x, y) && !!x.web && !!y.web && !(y.partes.length ? y.partes : [y.web]).some((p) => p.cabana_id === x.cabana_id));
    if (i < 0) {
      filas.push(x);
      continue;
    }
    const y = filas[i];
    const partes = [...(y.partes.length ? y.partes : [y.web!]), x.web!].sort((a, b) => a.cabana_id.localeCompare(b.cabana_id));
    const suma = (c: 'adultos' | 'ninos' | 'bebes' | 'mascotas') => (partes.every((p) => p[c] == null) ? null : partes.reduce((t, p) => t + (p[c] ?? 0), 0));
    const web: ReservaPanel = { ...partes[0], precio_total: partes.reduce((t, p) => t + p.precio_total, 0), adultos: suma('adultos'), ninos: suma('ninos'), bebes: suma('bebes'), mascotas: suma('mascotas') };
    filas[i] = { ...y, id: partes[0].id, ids: partes.map((p) => p.id), partes, web, total: web.precio_total, pers: personas(web) };
  }
  return filas;
}

// Reservas que solo están en Cierre. Una misma Tiny no se arrienda dos veces en las mismas fechas: si ya hay una fila, es la misma reserva.
function soloEnCierre(cierres: Cierre[], filas: Fila[]): Fila[] {
  const yaEsta = (c: Cierre) => filas.some((x) => x.fecha_inicio === c.llegada && x.fecha_fin === c.salida && (c.cabana === 'ambas' || x.cabana_id === c.cabana || x.partes.some((p) => p.cabana_id === c.cabana)));
  return cierres.filter((c) => c.situacion === 'vigente' && !yaEsta(c)).map((c) => ({
    id: c.id, ids: [c.id], partes: [], origen: 'cierre', cabana_id: c.cabana, fecha_inicio: c.llegada, fecha_fin: c.salida, noches: nochesEntre(c.llegada, c.salida),
    nombre: c.huesped, tel: null, email: null, canal: c.canal, notas: null, pers: '—', total: c.monto, raw: null, sit: null, web: null, despues: null,
  }));
}

const cabanaDe = (x: Fila) => (x.cabana_id === 'ambas' ? 'Naciente y Poniente' : x.partes.length ? x.partes.map((p) => nombreCabana(p.cabana_id)).join(' y ') : nombreCabana(x.cabana_id));

const fmtCreada = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Santiago' });
};

function personas(r: ReservaPanel) {
  if (r.adultos === null || r.adultos === undefined) return '—';
  const p = [plural(r.adultos, 'adulto', 'adultos')];
  if (r.ninos) p.push(plural(r.ninos, 'niño', 'niños'));
  if (r.bebes) p.push(plural(r.bebes, 'bebé', 'bebés'));
  if (r.mascotas) p.push(plural(r.mascotas, 'mascota', 'mascotas'));
  return p.join(', ');
}

function personasManual(b: Bloqueo) {
  if (b.adultos === null || b.adultos === undefined) return '—';
  const p = [plural(b.adultos, 'adulto', 'adultos')];
  if (b.ninos) p.push(plural(b.ninos, 'niño', 'niños'));
  if (b.bebes) p.push(plural(b.bebes, 'bebé', 'bebés'));
  if (b.mascotas) p.push(plural(b.mascotas, 'mascota', 'mascotas'));
  return p.join(', ');
}

// Una reserva "pendiente" se separa en dos: todavía dentro del tiempo para pagar, o ya vencida (no se pagó).
function situacion(r: ReservaPanel, vigenteDesde: string): Situacion {
  if (r.estado === 'pagada') return 'pagada';
  if (r.estado === 'rechazada') return 'rechazada';
  return dentroDeRetencion(r.created_at, vigenteDesde) ? 'pendiente' : 'sin_pagar';
}

const nochesEntre = (a: string, b: string) => Math.max(1, Math.round((msDe(b) - msDe(a)) / DIA));

// Reservas confirmadas (pagadas en la web o ingresadas a mano) y, aparte, los intentos de pago que no terminaron.
export default function ReservasAdmin({ datos, verCierre }: { datos: DatosPanel; verCierre: () => void }) {
  const { reservas, bloqueos, cierres, vigenteDesde, retencionMinutos } = datos;
  const [filtro, setFiltro] = useState<Filtro>('reservas');
  const [elegidaId, setElegidaId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editando, setEditando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [f, setF] = useState({ cabana: 'naciente' as CabanaId, desde: '', hasta: '', canal: 'airbnb', nombre: '', tel: '', email: '', notas: '', adultos: '', ninos: '', bebes: '', mascotas: '', valor: '' });

  const listas = useMemo<Record<Filtro, Fila[]>>(() => {
    const web: Fila[] = reservas.map((r) => ({
      id: r.id, ids: [r.id], partes: [], origen: 'web', cabana_id: r.cabana_id, fecha_inicio: r.fecha_inicio, fecha_fin: r.fecha_fin, noches: r.noches,
      nombre: r.huesped_nombre, tel: r.huesped_telefono, email: r.huesped_email, canal: 'web', notas: null, pers: personas(r), total: r.precio_total, raw: null, sit: situacion(r, vigenteDesde), web: r, despues: null,
    }));
    // Los bloqueos de canal "web" son el calendario de una reserva pagada: ya aparecen arriba
    const manual: Fila[] = bloqueos.filter((b: Bloqueo) => b.canal !== 'web').map((b) => ({
      id: b.id, ids: [b.id], partes: [], origen: 'manual', cabana_id: b.cabana_id, fecha_inicio: b.fecha_inicio, fecha_fin: b.fecha_fin, noches: nochesEntre(b.fecha_inicio, b.fecha_fin),
      nombre: b.huesped_nombre, tel: b.huesped_telefono, email: b.huesped_email, canal: b.canal, notas: b.notas, pers: personasManual(b), total: b.precio_total ?? null, raw: b, sit: null, web: null, despues: null,
    }));
    const porFecha = (a: Fila, b: Fila) => b.fecha_inicio.localeCompare(a.fecha_inicio);
    const pagadas = unirTinys(web.filter((x) => !esIntento(x))).sort(porFecha);
    const otros = [...manual, ...soloEnCierre(cierres, [...pagadas, ...manual])].sort(porFecha);
    const confirmadas = [...pagadas, ...otros].sort(porFecha);
    return { reservas: confirmadas, web: pagadas, otros, intentos: agruparIntentos(web.filter(esIntento), confirmadas) };
  }, [reservas, bloqueos, cierres, vigenteDesde]);

  const vista = FILTROS.find((fl) => fl.id === filtro) ?? FILTROS[0];
  const lista = listas[filtro];
  const elegida = lista.find((x) => x.id === elegidaId) ?? lista[0] ?? null;
  const est = elegida?.sit ? ETIQUETA[elegida.sit] : null;
  const enCurso = elegida?.sit === 'pendiente';

  function elegir(id: string) {
    setElegidaId(id);
    setEditando(false);
    setMsg(null);
  }

  function empezarEdicion(x: Fila) {
    setF({
      cabana: (x.cabana_id === 'poniente' ? 'poniente' : 'naciente') as CabanaId,
      desde: x.fecha_inicio, hasta: x.fecha_fin, canal: x.canal === 'web' ? 'airbnb' : x.canal,
      nombre: x.nombre ?? '', tel: x.tel ?? '', email: x.email ?? '', notas: x.notas ?? '',
      adultos: x.raw?.adultos != null ? String(x.raw.adultos) : '', ninos: x.raw?.ninos != null ? String(x.raw.ninos) : '',
      bebes: x.raw?.bebes != null ? String(x.raw.bebes) : '', mascotas: x.raw?.mascotas != null ? String(x.raw.mascotas) : '',
      valor: x.raw?.precio_total != null ? String(x.raw.precio_total) : '',
    });
    setMsg(null);
    setEditando(true);
  }

  async function guardar(x: Fila) {
    setGuardando(true);
    setMsg(null);
    try {
      const esManual = x.origen === 'manual';
      const enviar = (id: string) => fetch(esManual ? '/api/admin/bloqueos' : '/api/admin/reservas', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(esManual
          ? { id, cabanaId: f.cabana, fechaInicio: f.desde, fechaFin: f.hasta, canal: f.canal, huespedNombre: f.nombre, huespedTelefono: f.tel, huespedEmail: f.email, notas: f.notas, adultos: f.adultos, ninos: f.ninos, bebes: f.bebes, mascotas: f.mascotas, precioTotal: f.valor }
          : { id, huespedNombre: f.nombre, huespedTelefono: f.tel, huespedEmail: f.email }),
      });
      let res = await enviar(x.ids[0]);
      for (const id of x.ids.slice(1)) if (res.ok) res = await enviar(id);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMsg({ ok: false, text: data.error || 'No se pudo guardar el cambio.' });
      } else {
        setMsg({ ok: true, text: 'Cambios guardados.' });
        setEditando(false);
        datos.recargar();
      }
    } catch {
      setMsg({ ok: false, text: 'No se pudo conectar. Intenta de nuevo.' });
    }
    setGuardando(false);
  }

  async function eliminar(x: Fila) {
    const quien = `${x.nombre || 'Sin nombre'} (${rangoCorto(x.fecha_inicio, x.fecha_fin)})`;
    const pagada = x.sit === 'pagada';
    const pregunta = pagada
      ? `La reserva de ${quien} está PAGADA${x.partes.length ? ` (${x.partes.length} pagos: ${cabanaDe(x)})` : ''}. Si la eliminas se borra del registro y sus fechas quedan libres, pero el pago no se devuelve solo. Esto no se puede deshacer. ¿Eliminarla?`
      : esIntento(x)
        ? `¿Eliminar ${x.ids.length === 1 ? 'el intento' : `los ${x.ids.length} intentos`} sin pagar de ${quien}? Esto no se puede deshacer.`
        : `¿Eliminar la reserva de ${quien}? Sus fechas quedarán libres. Esto no se puede deshacer.`;
    if (!confirm(pregunta)) return;
    setMsg(null);
    try {
      const borrar = (id: string) => fetch(x.origen === 'manual' ? `/api/admin/bloqueos?id=${encodeURIComponent(id)}` : `/api/admin/reservas?id=${encodeURIComponent(id)}${pagada ? '&confirmarPagada=1' : ''}`, { method: 'DELETE' });
      let res = await borrar(x.ids[0]);
      for (const id of x.ids.slice(1)) if (res.ok) res = await borrar(id);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMsg({ ok: false, text: data.error || 'No se pudo eliminar.' });
        datos.recargar();
        return;
      }
      setMsg({ ok: true, text: esIntento(x) ? 'Intento eliminado.' : 'Reserva eliminada.' });
      setEditando(false);
      datos.recargar();
    } catch {
      setMsg({ ok: false, text: 'No se pudo conectar. Intenta de nuevo.' });
    }
  }

  // Bajo el estado de un intento: cuántas veces probó y si al final reservó
  const notaIntento = (x: Fila) => (esIntento(x) ? [x.ids.length > 1 ? `${x.ids.length} intentos` : '', x.despues ? `Reservó por ${x.despues}` : ''].filter(Boolean).join('. ') : '');
  const estado = (x: Fila) => (x.sit ? <span className={`chip ${ETIQUETA[x.sit].clase}`}>{ETIQUETA[x.sit].texto}</span> : <Chip canal={x.canal} />);
  const personasDe = (x: Fila) => x.pers;

  return (
    <>
      <Cabecera titulo="Reservas" ayuda={vista.ayuda}>
        <button type="button" className="btn" onClick={datos.recargar}>Actualizar</button>
      </Cabecera>

      {datos.error && <div className="alert bad" role="alert"><b>{datos.error}</b></div>}
      {msg && !elegida && <div className={msg.ok ? 'msg-ok' : 'alert bad'} role="status">{msg.ok ? msg.text : <b>{msg.text}</b>}</div>}

      <div className="seg" role="group" aria-label="Elegir lista">
        {FILTROS.map((fl) => (
          <button key={fl.id} type="button" className={filtro === fl.id ? 'on' : ''} aria-pressed={filtro === fl.id} onClick={() => { setFiltro(fl.id); setMsg(null); }}>
            {fl.titulo}<i>{listas[fl.id].length}</i>
          </button>
        ))}
      </div>

      {lista.length === 0 ? (
        <section className="panel"><div className="sub">{vista.vacio}</div></section>
      ) : (
        <div className="split">
          <section className="panel" style={{ padding: '8px 12px' }} aria-label="Lista de reservas">
            <div className="tbl-wrap" style={{ maxHeight: 640, overflowY: 'auto' }}>
              <table className="tbl">
                <thead>
                  <tr><th>Estado</th><th>Fechas</th><th>Cabaña</th><th>Huésped</th><th>Personas</th><th style={{ textAlign: 'right' }}>Total</th><th aria-label="Acciones" /></tr>
                </thead>
                <tbody>
                  {lista.map((x) => (
                    <tr key={x.id} className={elegida?.id === x.id ? 'sel' : ''} onClick={() => elegir(x.id)} style={{ cursor: 'pointer' }}>
                      <td>{estado(x)}{notaIntento(x) && <small>{notaIntento(x)}</small>}</td>
                      <td>{rangoCorto(x.fecha_inicio, x.fecha_fin)}<small>{plural(x.noches, 'noche', 'noches')}</small></td>
                      <td>{cabanaDe(x)}{x.partes.length > 0 && <small>{x.partes.length} pagos</small>}</td>
                      <td>
                        <button type="button" className="link" style={{ textDecoration: 'none', color: 'inherit', textAlign: 'left' }} onClick={() => elegir(x.id)} aria-label={`Ver el detalle de la reserva de ${x.nombre || 'sin nombre'}`}>
                          {x.nombre || 'Sin nombre'}
                        </button>
                        <small>{x.tel || ''}</small>
                      </td>
                      <td>{personasDe(x)}</td>
                      <td className="num">{x.total !== null ? fmtCLP(x.total) : '—'}</td>
                      <td style={{ width: 80, textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {x.sit !== 'pendiente' && x.origen !== 'cierre' && (
                          <>
                            <button type="button" className="icon-btn" title="Editar reserva" aria-label={`Editar la reserva de ${x.nombre || 'sin nombre'}`} onClick={(ev) => { ev.stopPropagation(); setElegidaId(x.id); empezarEdicion(x); }}>
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>
                            </button>
                            <button type="button" className="icon-btn" title="Eliminar reserva" aria-label={`Eliminar la reserva de ${x.nombre || 'sin nombre'}`} onClick={(ev) => { ev.stopPropagation(); eliminar(x); }}>
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="rcards">
              {lista.map((x) => (
                <button type="button" key={x.id} className={`rcard ${elegida?.id === x.id ? 'sel' : ''}`} onClick={() => elegir(x.id)}>
                  <span className="l1"><b>{x.nombre || 'Sin nombre'}</b><span className="tot">{x.total !== null ? fmtCLP(x.total) : etiquetaCanal(x.canal)}</span></span>
                  <small>{cabanaDe(x)}, {rangoCorto(x.fecha_inicio, x.fecha_fin)}{x.pers !== '—' ? `, ${x.pers}` : ''}</small>
                  <span>{estado(x)}</span>
                  {notaIntento(x) && <small>{notaIntento(x)}</small>}
                </button>
              ))}
            </div>
          </section>

          {elegida && (
            <aside className="panel drawer" aria-label="Detalle">
              {estado(elegida)}
                <>
                  <h2 style={{ marginTop: 10 }}>{elegida.nombre || 'Sin nombre'}</h2>
                  <div style={{ color: 'var(--mute)', fontSize: 14 }}>Tiny House {cabanaDe(elegida)}, {plural(elegida.noches, 'noche', 'noches')}</div>
                  <hr />
                  <dl className="kv">
                    <dt>Llegada</dt><dd>{fechaCompleta(elegida.fecha_inicio).replace(/^./, (c) => c.toUpperCase())}</dd>
                    <dt>Salida</dt><dd>{fechaCompleta(elegida.fecha_fin).replace(/^./, (c) => c.toUpperCase())}</dd>
                    {elegida.web && (<><dt>Personas</dt><dd>{personas(elegida.web)}</dd></>)}
                    {elegida.web?.codigo_descuento && (<><dt>Código</dt><dd>{elegida.web.codigo_descuento}</dd></>)}
                    {elegida.web && (<><dt>{elegida.web.estado === 'pagada' ? 'Total pagado' : 'Total'}</dt><dd>{fmtCLP(elegida.web.precio_total)}</dd></>)}
                    {!elegida.web && (<><dt>Personas</dt><dd>{elegida.pers}</dd><dt>Canal</dt><dd>{etiquetaCanal(elegida.canal)}</dd><dt>Valor</dt><dd>{elegida.total !== null ? fmtCLP(elegida.total) : '—'}</dd></>)}
                  </dl>
                  <hr />
                  <dl className="kv">
                    <dt>Celular</dt><dd>{elegida.tel || '—'}</dd>
                    <dt>Correo</dt><dd style={{ overflowWrap: 'anywhere' }}>{elegida.email || '—'}</dd>
                    {elegida.notas && (<><dt>Notas</dt><dd>{elegida.notas}</dd></>)}
                  </dl>
                  {elegida.web && est && (
                    <>
                      <hr />
                      <dl className="kv">
                        <dt>Pago</dt>
                        <dd>
                          {elegida.web.estado === 'pagada' && 'Confirmado por Flow'}
                          {elegida.web.estado === 'rechazada' && 'Rechazado por Flow'}
                          {elegida.web.estado === 'pendiente' && (est.clase === 'wait' ? `En curso: tiene ${retencionMinutos} minutos para pagar` : 'No se completó el pago')}
                        </dd>
                        {elegida.partes.map((p) => (
                          <React.Fragment key={p.id}><dt>{nombreCabana(p.cabana_id)}</dt><dd>{fmtCLP(p.precio_total)}, n.º {p.id.slice(0, 8).toUpperCase()}</dd></React.Fragment>
                        ))}
                        {esIntento(elegida) && elegida.ids.length > 1 && (<><dt>Intentos</dt><dd>{elegida.ids.length}, este es el último</dd></>)}
                        {elegida.despues && (<><dt>Al final</dt><dd>Reservó por {elegida.despues}</dd></>)}
                        {elegida.partes.length === 0 && (<><dt>N.º de reserva</dt><dd>{elegida.id.slice(0, 8).toUpperCase()}</dd></>)}
                        <dt>Creada</dt><dd>{fmtCreada(elegida.web.created_at)}</dd>
                      </dl>
                    </>
                  )}
                  {msg && <div className={msg.ok ? 'msg-ok' : 'msg-err'} role="status" style={{ marginTop: 12 }}>{msg.text}</div>}
                  {elegida.origen === 'cierre' && (
                    <>
                      <hr />
                      <button type="button" className="btn" onClick={verCierre}>Ver en Cierre</button>
                    </>
                  )}
                  {!enCurso && elegida.origen !== 'cierre' && (
                    <>
                      <hr />
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button type="button" className="btn" onClick={() => empezarEdicion(elegida)}>Editar</button>
                        <button type="button" className="btn danger" onClick={() => eliminar(elegida)}>Eliminar</button>
                      </div>
                    </>
                  )}
                </>
            </aside>
          )}

          {elegida && editando && (
            <div className="modal-fondo" onMouseDown={(e) => { if (e.target === e.currentTarget) { setEditando(false); setMsg(null); } }}>
              <form className="modal" role="dialog" aria-modal="true" aria-labelledby="e-titulo" onSubmit={(e) => { e.preventDefault(); guardar(elegida); }} onKeyDown={(e) => { if (e.key === 'Escape') { setEditando(false); setMsg(null); } }}>
                <div className="modal-cab">
                  <div>
                    <h2 id="e-titulo">Editar reserva</h2>
                    <div className="sub">{elegida.nombre || 'Sin nombre'}, Tiny House {cabanaDe(elegida)}</div>
                  </div>
                  <button type="button" className="icon-btn" aria-label="Cerrar" onClick={() => { setEditando(false); setMsg(null); }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                  </button>
                </div>
                <div className="modal-cuerpo">
                  {elegida.origen === 'manual' ? (
                    <>
                      <div className="field">
                        <span id="e-cab" style={{ fontWeight: 600, fontSize: 13 }}>Cabaña</span>
                        <div className="seg" role="group" aria-labelledby="e-cab">
                          {(['naciente', 'poniente'] as CabanaId[]).map((c) => (
                            <button key={c} type="button" className={f.cabana === c ? 'on' : ''} aria-pressed={f.cabana === c} onClick={() => setF({ ...f, cabana: c })}>{nombreCabana(c)}</button>
                          ))}
                        </div>
                      </div>
                      <div className="field">
                        <label htmlFor="e-canal">Canal</label>
                        <div className="inp"><select id="e-canal" value={f.canal} onChange={(e) => setF({ ...f, canal: e.target.value })}><option value="airbnb">Airbnb</option><option value="booking">Booking</option><option value="otro">Otro</option></select></div>
                      </div>
                      <div className="field"><label htmlFor="e-desde">Llegada</label><div className="inp"><input id="e-desde" type="date" value={f.desde} onChange={(e) => setF({ ...f, desde: e.target.value })} /></div></div>
                      <div className="field"><label htmlFor="e-hasta">Salida</label><div className="inp"><input id="e-hasta" type="date" value={f.hasta} onChange={(e) => setF({ ...f, hasta: e.target.value })} /></div></div>
                    </>
                  ) : (
                    <div className="sub modal-ancho">Las fechas y el pago de una reserva hecha en la web no se cambian. Aquí corriges los datos del huésped.</div>
                  )}
                  {elegida.origen === 'manual' && (
                    <>
                      <div className="field"><label htmlFor="e-adu">Adultos</label><div className="inp"><input id="e-adu" type="number" min="0" inputMode="numeric" value={f.adultos} onChange={(e) => setF({ ...f, adultos: e.target.value })} /></div></div>
                      <div className="field"><label htmlFor="e-nin">Niños</label><div className="inp"><input id="e-nin" type="number" min="0" inputMode="numeric" value={f.ninos} onChange={(e) => setF({ ...f, ninos: e.target.value })} /></div></div>
                      <div className="field"><label htmlFor="e-beb">Bebés</label><div className="inp"><input id="e-beb" type="number" min="0" inputMode="numeric" value={f.bebes} onChange={(e) => setF({ ...f, bebes: e.target.value })} /></div></div>
                      <div className="field"><label htmlFor="e-mas">Mascotas</label><div className="inp"><input id="e-mas" type="number" min="0" inputMode="numeric" value={f.mascotas} onChange={(e) => setF({ ...f, mascotas: e.target.value })} /></div></div>
                      <div className="field modal-ancho"><label htmlFor="e-valor">Valor de la reserva (CLP)</label><div className="inp"><span>$</span><input id="e-valor" type="number" min="0" inputMode="numeric" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} placeholder="Lo que pagó el huésped" /></div></div>
                    </>
                  )}
                  <div className="field"><label htmlFor="e-nom">Nombre del huésped</label><div className="inp"><input id="e-nom" type="text" autoFocus value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} /></div></div>
                  <div className="field"><label htmlFor="e-cel">Celular</label><div className="inp"><input id="e-cel" type="tel" value={f.tel} onChange={(e) => setF({ ...f, tel: e.target.value })} /></div></div>
                  <div className="field"><label htmlFor="e-mail">Correo</label><div className="inp"><input id="e-mail" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div></div>
                  {elegida.origen === 'manual' && (
                    <div className="field"><label htmlFor="e-notas">Notas</label><div className="inp"><input id="e-notas" type="text" value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} placeholder="Ej: reserva por Booking" /></div></div>
                  )}
                </div>
                <div className="modal-pie">
                  {msg && !msg.ok ? <span className="msg-err" role="alert">{msg.text}</span> : <span />}
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="btn" onClick={() => { setEditando(false); setMsg(null); }}>Cancelar</button>
                    <button type="submit" className="btn pri" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar cambios'}</button>
                  </div>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </>
  );
}
