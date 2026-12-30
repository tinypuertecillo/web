'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CAMPOS_CIERRE, esDeCanal, estadoDe, pasosDe, pendientesDe, type Cierre, type EstadoCierre, type Paso } from '@/lib/cierre';
import { fechaCorta, nombreCabana, nombreMes, plural, rangoCorto } from '@/lib/panelUtils';
import { Cabecera, Chip, fmtCLP } from './ui';

type Filtro = 'todas' | EstadoCierre;
type Form = Record<string, string>;
type Msg = { ok: boolean; text: string } | null;

const ESTADOS: Record<EstadoCierre, { texto: string; clase: string }> = {
  falta: { texto: 'Falta algo', clase: 'wait' },
  lista: { texto: 'Lista para cerrar', clase: 'bok' },
  cerrada: { texto: 'Cerrada', clase: 'ok' },
};
const FILTROS: { id: Filtro; titulo: string }[] = [
  { id: 'todas', titulo: 'Todas' },
  { id: 'falta', titulo: 'Falta algo' },
  { id: 'lista', titulo: 'Listas para cerrar' },
  { id: 'cerrada', titulo: 'Cerradas' },
];
const COLUMNAS: { id: Paso['id']; titulo: string }[] = [
  { id: 'pago', titulo: 'Pago' },
  { id: 'boleta', titulo: 'Boleta' },
  { id: 'banco', titulo: 'Banco' },
  { id: 'factura', titulo: 'Factura canal' },
  { id: 'comision', titulo: 'Comisión' },
];
const CANAL_LARGO: Record<string, string> = { web: 'Sitio web', airbnb: 'Airbnb', booking: 'Booking', otro: 'Otro' };
const MEDIOS: Record<string, string> = { airbnb: 'Airbnb', flow: 'Flow', transferencia: 'Transferencia', otro: 'Otro' };
const SITUACIONES: Record<string, string> = { vigente: 'Vigente', cancelada: 'Cancelada', no_presentada: 'No se presentó' };
const RESPALDOS: Record<string, string> = { sii: 'Está en el SII', archivo: 'Guardada en Cerebro' };
const tinyDe = (c: string) => (c === 'ambas' ? 'Las dos Tiny' : nombreCabana(c));

type Campo = { id: string; label: string; tipo: 'fecha' | 'monto' | 'texto' | 'opcion'; opciones?: Record<string, string>; ayuda?: string; solo?: (f: Form) => boolean };
const deCanal = (f: Form) => f.canal === 'airbnb' || f.canal === 'booking';
const GRUPOS: { titulo: string; solo?: (f: Form) => boolean; campos: Campo[] }[] = [
  { titulo: 'Reserva', campos: [
    { id: 'canal', label: 'Canal', tipo: 'opcion', opciones: CANAL_LARGO },
    { id: 'codigo', label: 'N.º de reserva', tipo: 'texto' },
    { id: 'huesped', label: 'Huésped', tipo: 'texto' },
    { id: 'cabana', label: 'Tiny', tipo: 'opcion', opciones: { naciente: 'Naciente', poniente: 'Poniente', ambas: 'Las dos' } },
    { id: 'llegada', label: 'Llegada', tipo: 'fecha' },
    { id: 'salida', label: 'Salida', tipo: 'fecha' },
    { id: 'reservado_el', label: 'Reservó el', tipo: 'fecha' },
    { id: 'situacion', label: 'Situación', tipo: 'opcion', opciones: SITUACIONES },
  ] },
  { titulo: 'Pago del huésped', campos: [
    { id: 'monto', label: 'Pagó (con IVA)', tipo: 'monto' },
    { id: 'pagado_el', label: 'Fecha de pago', tipo: 'fecha' },
    { id: 'medio_pago', label: 'Medio de pago', tipo: 'opcion', opciones: MEDIOS },
    { id: 'flow_comision', label: 'Comisión de Flow', tipo: 'monto', solo: (f) => f.medio_pago === 'flow' },
    { id: 'flow_documento', label: 'Factura de Flow', tipo: 'texto', solo: (f) => f.medio_pago === 'flow' },
  ] },
  { titulo: 'Boleta', campos: [
    { id: 'boleta_folio', label: 'Folio', tipo: 'texto' },
    { id: 'boleta_monto', label: 'Monto', tipo: 'monto', ayuda: 'Si la boleta junta varias reservas, solo la parte de esta.' },
    { id: 'boleta_fecha', label: 'Fecha de emisión', tipo: 'fecha' },
  ] },
  { titulo: 'Abono en el banco', campos: [
    { id: 'banco_monto', label: 'Monto', tipo: 'monto', ayuda: 'Si el depósito junta varias reservas, solo la parte de esta.' },
    { id: 'banco_fecha', label: 'Fecha', tipo: 'fecha' },
  ] },
  { titulo: 'Factura exenta del canal', solo: deCanal, campos: [
    { id: 'comision', label: 'Comisión de la reserva', tipo: 'monto' },
    { id: 'doc_numero', label: 'N.º de factura', tipo: 'texto' },
    { id: 'doc_fecha', label: 'Fecha de la factura', tipo: 'fecha' },
    { id: 'doc_monto', label: 'Parte de esta reserva', tipo: 'monto' },
    { id: 'doc_total', label: 'Total de la factura', tipo: 'monto' },
    { id: 'doc_respaldo', label: 'Respaldo', tipo: 'opcion', opciones: RESPALDOS },
    { id: 'comision_pagada_el', label: 'Comisión pagada el', tipo: 'fecha', solo: (f) => f.canal === 'booking' },
    { id: 'comision_cargo', label: 'Cargo en la cuenta de Tiny', tipo: 'texto', ayuda: 'Fecha y monto con que aparece en la cartola.', solo: (f) => f.canal === 'booking' },
  ] },
  { titulo: 'Notas', campos: [{ id: 'notas', label: 'Nota interna', tipo: 'texto', ayuda: 'Si se canceló o no se presentó, anota el motivo.' }] },
];

const aForm = (c: Cierre | null): Form => Object.fromEntries(CAMPOS_CIERRE.map((k) => {
  const v = c ? (c as unknown as Record<string, unknown>)[k] : k === 'situacion' ? 'vigente' : null;
  return [k, v === null || v === undefined ? '' : String(v)];
}));

async function pedir(metodo: 'GET' | 'POST' | 'PATCH', cuerpo?: unknown): Promise<{ data?: { cierres?: Cierre[]; cierre?: Cierre }; error?: string }> {
  try {
    const res = await fetch('/api/admin/cierre', { method: metodo, headers: { 'Content-Type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    const data = await res.json().catch(() => ({}));
    return res.ok ? { data } : { error: data.error || 'No se pudo completar. Intenta de nuevo.' };
  } catch {
    return { error: 'No se pudo conectar. Intenta de nuevo.' };
  }
}

function Marca({ paso }: { paso?: Paso }) {
  if (!paso) return <span className="quiet" title="No aplica">—<span className="sr-only">No aplica</span></span>;
  return (
    <span className={`marca ${paso.ok ? 'si' : 'no'}`} title={paso.detalle}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paso.ok ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <path d="M12 6v7M12 17.5v.01" />}</svg>
      <span className="sr-only">{paso.ok ? 'Listo' : paso.detalle}</span>
    </span>
  );
}

function Formulario({ inicial, onCerrar, onGuardado }: { inicial: Cierre | null; onCerrar: () => void; onGuardado: (c: Cierre) => void }) {
  const [f, setF] = useState<Form>(() => aForm(inicial));
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError('');
    const r = await pedir(inicial ? 'PATCH' : 'POST', inicial ? { ...f, id: inicial.id } : f);
    setGuardando(false);
    if (r.data?.cierre) onGuardado(r.data.cierre);
    else setError(r.error || 'No se pudo guardar.');
  }

  return (
    <div className="modal-fondo">
      <form className="modal ancho" role="dialog" aria-modal="true" aria-labelledby="c-titulo" onSubmit={guardar} onKeyDown={(e) => { if (e.key === 'Escape') onCerrar(); }}>
        <div className="modal-cab">
          <div>
            <h2 id="c-titulo">{inicial ? 'Editar cierre' : 'Agregar reserva'}</h2>
            <div className="sub">{inicial ? `${inicial.huesped}, ${rangoCorto(inicial.llegada, inicial.salida)}` : 'Completa lo que tengas; el resto lo agregas después.'}</div>
          </div>
          <button type="button" className="icon-btn" aria-label="Cerrar ventana" onClick={onCerrar}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <div className="modal-cuerpo tres">
          {GRUPOS.filter((g) => !g.solo || g.solo(f)).map((g) => (
            <fieldset key={g.titulo} className="modal-ancho grupo">
              <legend>{g.titulo}</legend>
              {g.campos.filter((c) => !c.solo || c.solo(f)).map((c, i) => (
                <div key={c.id} className={`field ${c.id === 'notas' ? 'modal-ancho' : ''}`}>
                  <label htmlFor={`c-${c.id}`}>{c.label}</label>
                  <div className="inp">
                    {c.tipo === 'monto' && <span>$</span>}
                    {c.tipo === 'opcion' ? (
                      <select id={`c-${c.id}`} autoFocus={g.titulo === 'Reserva' && i === 0} value={f[c.id]} onChange={(e) => setF({ ...f, [c.id]: e.target.value })}>
                        <option value="">Elegir</option>
                        {Object.entries(c.opciones!).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                      </select>
                    ) : (
                      <input id={`c-${c.id}`} type={c.tipo === 'fecha' ? 'date' : c.tipo === 'monto' ? 'number' : 'text'} min={c.tipo === 'monto' ? 0 : undefined} inputMode={c.tipo === 'monto' ? 'numeric' : undefined} aria-describedby={c.ayuda ? `c-${c.id}-a` : undefined} value={f[c.id]} onChange={(e) => setF({ ...f, [c.id]: e.target.value })} />
                    )}
                  </div>
                  {c.ayuda && <small id={`c-${c.id}-a`}>{c.ayuda}</small>}
                </div>
              ))}
            </fieldset>
          ))}
        </div>
        <div className="modal-pie">
          {error ? <span className="msg-err" role="alert">{error}</span> : <span />}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn" onClick={onCerrar}>Cancelar</button>
            <button type="submit" className="btn pri" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
          </div>
        </div>
      </form>
    </div>
  );
}

// Cierre: por cada reserva, si el pago, la boleta, el banco y la factura del canal coinciden. Control interno.
export default function CierreAdmin() {
  const [cierres, setCierres] = useState<Cierre[] | null>(null);
  const [error, setError] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [mes, setMes] = useState('');
  const [elegidaId, setElegidaId] = useState('');
  const [editando, setEditando] = useState<'nueva' | 'elegida' | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [ocupado, setOcupado] = useState(false);

  const aplicar = useCallback((r: Awaited<ReturnType<typeof pedir>>) => {
    setError(r.error ?? '');
    if (r.data?.cierres) setCierres(r.data.cierres);
  }, []);
  useEffect(() => {
    let cancelado = false;
    pedir('GET').then((r) => { if (!cancelado) aplicar(r); });
    return () => { cancelado = true; };
  }, [aplicar]);

  const todas = useMemo(() => cierres ?? [], [cierres]);
  const meses = useMemo(() => [...new Set(todas.map((c) => c.llegada.slice(0, 7)))].sort().reverse(), [todas]);
  const delMes = useMemo(() => todas.filter((c) => !mes || c.llegada.startsWith(mes)), [todas, mes]);
  const lista = delMes.filter((c) => filtro === 'todas' || estadoDe(c, todas) === filtro);
  const elegida = lista.find((c) => c.id === elegidaId) ?? lista[0] ?? null;
  const suma = (campo: 'monto' | 'boleta_monto' | 'doc_monto' | 'banco_monto') => delMes.filter((c) => c.situacion === 'vigente').reduce((s, c) => s + (c[campo] ?? 0), 0);
  const cerradas = delMes.filter((c) => c.cerrada_el).length;

  function guardado(c: Cierre) {
    setCierres([c, ...todas.filter((x) => x.id !== c.id)].sort((a, b) => b.llegada.localeCompare(a.llegada) || a.codigo.localeCompare(b.codigo)));
    setElegidaId(c.id);
    setFiltro('todas');
    setMes('');
    setEditando(null);
    setMsg({ ok: true, text: 'Cambios guardados.' });
  }
  async function accion(c: Cierre, que: 'cerrar' | 'reabrir') {
    setOcupado(true);
    setMsg(null);
    const r = await pedir('PATCH', { id: c.id, accion: que });
    setOcupado(false);
    if (r.data?.cierre) {
      guardado(r.data.cierre);
      setMsg({ ok: true, text: que === 'cerrar' ? 'Reserva cerrada.' : 'Reserva abierta de nuevo.' });
    } else setMsg({ ok: false, text: r.error || 'No se pudo guardar.' });
  }

  const estado = (c: Cierre) => { const e = ESTADOS[estadoDe(c, todas)]; return <span className={`chip ${e.clase}`}>{e.texto}</span>; };
  const faltan = elegida ? pendientesDe(elegida, todas) : [];

  return (
    <>
      <Cabecera titulo="Cierre" ayuda="Cada reserva con su pago, boleta, abono y factura del canal. Es un control interno: no cambia nada en el SII.">
        {cierres && <button type="button" className="btn pri" onClick={() => { setMsg(null); setEditando('nueva'); }}>Agregar reserva</button>}
      </Cabecera>

      {error && <div className="alert bad" role="alert"><b>{error}</b></div>}
      {!cierres && !error && <div className="skel" role="status" aria-label="Cargando el cierre" />}

      {cierres && (
        <>
          <div className="kpis">
            <div className="kpi"><span>Reservas cerradas</span><strong>{cerradas} de {delMes.length}</strong></div>
            <div className="kpi"><span>Pagaron los huéspedes</span><strong>{fmtCLP(suma('monto'))}</strong><small>En boletas: {fmtCLP(suma('boleta_monto'))}</small></div>
            <div className="kpi"><span>Facturaron los canales</span><strong>{fmtCLP(suma('doc_monto'))}</strong><small>Facturas exentas</small></div>
            <div className="kpi"><span>Llegó al banco</span><strong>{fmtCLP(suma('banco_monto'))}</strong></div>
          </div>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center' }}>
            <div className="seg" role="group" aria-label="Elegir lista">
              {FILTROS.map((x) => (
                <button key={x.id} type="button" className={filtro === x.id ? 'on' : ''} aria-pressed={filtro === x.id} onClick={() => { setFiltro(x.id); setMsg(null); }}>
                  {x.titulo}<i>{x.id === 'todas' ? delMes.length : delMes.filter((c) => estadoDe(c, todas) === x.id).length}</i>
                </button>
              ))}
            </div>
            <div className="inp" style={{ width: 210 }}>
              <select aria-label="Mes de llegada" value={mes} onChange={(e) => setMes(e.target.value)}>
                <option value="">Todos los meses</option>
                {meses.map((m) => <option key={m} value={m}>{nombreMes(`${m}-01`).replace(/^./, (l) => l.toUpperCase())} {m.slice(0, 4)}</option>)}
              </select>
            </div>
          </div>

          {!elegida ? (
            <section className="panel"><div className="sub">{todas.length === 0 ? 'Todavía no hay reservas en el cierre. Agrega la primera.' : 'No hay reservas en esta lista.'}</div></section>
          ) : (
            <div className="split">
              <section className="panel" style={{ padding: '8px 12px' }} aria-label="Reservas">
                <div className="tbl-wrap">
                  <table className="tbl">
                    <thead><tr><th>Huésped</th><th>Estadía</th><th style={{ textAlign: 'right' }}>Pagó</th>{COLUMNAS.map((c) => <th key={c.id} style={{ textAlign: 'center' }}>{c.titulo}</th>)}<th>Estado</th></tr></thead>
                    <tbody>
                      {lista.map((c) => {
                        const pasos = pasosDe(c, todas);
                        return (
                          <tr key={c.id} className={elegida.id === c.id ? 'sel' : ''} style={{ cursor: 'pointer' }} onClick={() => { setElegidaId(c.id); setMsg(null); }}>
                            <td>
                              <button type="button" className="link" style={{ textDecoration: 'none', color: 'inherit', textAlign: 'left' }} aria-label={`Ver el cierre de ${c.huesped}`}>{c.huesped}</button>
                              <small>{CANAL_LARGO[c.canal]} {c.codigo}</small>
                            </td>
                            <td className="nw">{rangoCorto(c.llegada, c.salida)}<small>{tinyDe(c.cabana)}</small></td>
                            <td className="num">{c.monto === null ? '—' : fmtCLP(c.monto)}</td>
                            {COLUMNAS.map((k) => <td key={k.id} style={{ textAlign: 'center' }}><Marca paso={pasos.find((p) => p.id === k.id)} /></td>)}
                            <td className="nw">{estado(c)}{c.situacion !== 'vigente' && <small>{SITUACIONES[c.situacion]}</small>}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="rcards">
                  {lista.map((c) => {
                    const pasos = pasosDe(c, todas);
                    return (
                      <button type="button" key={c.id} className={`rcard ${elegida.id === c.id ? 'sel' : ''}`} onClick={() => { setElegidaId(c.id); setMsg(null); }}>
                        <span className="l1"><b>{c.huesped}</b><span className="tot">{c.monto === null ? '—' : fmtCLP(c.monto)}</span></span>
                        <small>{CANAL_LARGO[c.canal]}, {tinyDe(c.cabana)}, {rangoCorto(c.llegada, c.salida)}</small>
                        <span className="l1"><span>{estado(c)}</span><small>{pasos.length > 0 ? `${pasos.filter((p) => p.ok).length} de ${pasos.length} listos` : SITUACIONES[c.situacion]}</small></span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <aside className="panel drawer" aria-label="Detalle del cierre">
                <div className="chips" style={{ justifyContent: 'flex-start' }}><Chip canal={elegida.canal} />{estado(elegida)}</div>
                <h2 style={{ marginTop: 10 }}>{elegida.huesped}</h2>
                <div style={{ color: 'var(--mute)', fontSize: 14 }}>
                  {tinyDe(elegida.cabana)}, {rangoCorto(elegida.llegada, elegida.salida)} {elegida.salida.slice(0, 4)}<br />
                  Reserva {elegida.codigo}{elegida.reservado_el ? `, hecha el ${fechaCorta(elegida.reservado_el)}` : ''}
                </div>
                <hr />
                {pasosDe(elegida, todas).length > 0 ? (
                  <ol className="pasos">
                    {pasosDe(elegida, todas).map((p) => (
                      <li key={p.id}>
                        <Marca paso={p} />
                        <div>
                          <b>{p.titulo}</b>
                          <span>{p.detalle}</span>
                          {p.id === 'pago' && elegida.medio_pago && <span>Por {MEDIOS[elegida.medio_pago]}{elegida.medio_pago === 'flow' && elegida.flow_comision !== null ? `, que descontó ${fmtCLP(elegida.flow_comision)}${elegida.flow_documento ? ` (factura ${elegida.flow_documento})` : ''}` : ''}</span>}
                          {p.id === 'boleta' && elegida.boleta_fecha && <span>Emitida el {fechaCorta(elegida.boleta_fecha)} {elegida.boleta_fecha.slice(0, 4)}</span>}
                          {p.id === 'factura' && elegida.doc_numero && <span style={{ overflowWrap: 'anywhere' }}>N.º {elegida.doc_numero}{elegida.doc_respaldo ? `. ${RESPALDOS[elegida.doc_respaldo]}` : ''}</span>}
                          {p.id === 'comision' && elegida.comision_cargo && <span>{elegida.comision_cargo}</span>}
                        </div>
                      </li>
                    ))}
                  </ol>
                ) : <p style={{ margin: 0 }}>{SITUACIONES[elegida.situacion]}.</p>}
                {elegida.notas && <div className="msg" style={{ marginTop: 16 }}>{elegida.notas}</div>}
                <hr />
                {!elegida.cerrada_el && faltan.length > 0 && <p className="nota" style={{ marginBottom: 12 }}>{esDeCanal(elegida) && elegida.situacion === 'vigente' ? 'Se podrá cerrar cuando la comisión quede pagada y todo coincida.' : 'Se podrá cerrar cuando esté todo completo.'} {plural(faltan.length, 'punto pendiente', 'puntos pendientes')}.</p>}
                {elegida.cerrada_el && <p className="nota" style={{ marginBottom: 12 }}>Cerrada el {new Date(elegida.cerrada_el).toLocaleDateString('es-CL', { timeZone: 'America/Santiago' })}. Para cambiarla, reábrela.</p>}
                {msg && <div className={msg.ok ? 'msg-ok' : 'msg-err'} role="status" style={{ marginBottom: 12 }}>{msg.text}</div>}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {elegida.cerrada_el ? (
                    <button type="button" className="btn" disabled={ocupado} onClick={() => accion(elegida, 'reabrir')}>Reabrir</button>
                  ) : (
                    <>
                      <button type="button" className="btn pri" disabled={ocupado || faltan.length > 0} onClick={() => accion(elegida, 'cerrar')}>Cerrar reserva</button>
                      <button type="button" className="btn" disabled={ocupado} onClick={() => { setMsg(null); setEditando('elegida'); }}>Editar</button>
                    </>
                  )}
                </div>
              </aside>
            </div>
          )}
        </>
      )}

      {editando && <Formulario inicial={editando === 'elegida' ? elegida : null} onCerrar={() => setEditando(null)} onGuardado={guardado} />}
    </>
  );
}
