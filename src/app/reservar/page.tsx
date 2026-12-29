'use client';

import { trackPixel } from '@/lib/metaPixel';

import Image from 'next/image';
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';

type Cabin = 'naciente' | 'poniente';

// Las fechas se manejan como texto AAAA-MM-DD (se comparan y ordenan como texto).
type DateCell = string;

type Huespedes = { adultos: number; ninos: number; bebes: number; mascotas: number };
type Capacidad = { maxHuespedes: number; maxAdultos: number; maxNinos: number; maxBebes: number; maxMascotas: number };
type Cotizacion = {
  noches: number;
  subtotalNoches: number;
  extrasTotal: number;
  extrasDetalle: { tipo: 'adulto' | 'nino' | 'bebe' | 'mascota'; cantidad: number; monto: number }[];
  subtotal: number;
  descuentoPct: number;
  descuento: number;
  total: number;
};

const EXTRA_LABEL: Record<string, string> = {
  adulto: 'Adulto adicional',
  nino: 'Niños',
  bebe: 'Bebés',
  mascota: 'Mascotas',
};

const CAPACIDAD_INICIAL: Record<Cabin, Capacidad> = {
  naciente: { maxHuespedes: 4, maxAdultos: 3, maxNinos: 1, maxBebes: 10, maxMascotas: 1 },
  poniente: { maxHuespedes: 4, maxAdultos: 3, maxNinos: 1, maxBebes: 10, maxMascotas: 1 },
};

type BloqueoApi = { cabana_id: Cabin; fecha_inicio: string; fecha_fin: string };

const CABINS: Cabin[] = ['naciente', 'poniente'];

const CABIN_LABEL: Record<Cabin, string> = {
  naciente: 'Tiny House Naciente',
  poniente: 'Tiny House Poniente',
};

const CABIN_CORTO: Record<Cabin, string> = { naciente: 'Naciente', poniente: 'Poniente' };

const CABIN_FOTO: Record<Cabin, string> = {
  naciente: '/tinys/naciente.webp',
  poniente: '/tinys/poniente.webp',
};

// Qué calendario está desplegado: el de llegada o el de salida de una Tiny
type Campo = 'llegada' | 'salida';
type CalendarioAbierto = { cabin: Cabin; campo: Campo };

// Cuántos meses hacia adelante muestra el calendario, contando el mes actual.
const MESES_VISIBLES = 12;
const NOMBRES_MES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DAY_MS = 24 * 60 * 60 * 1000;

type Mes = { y: number; m: number; label: string; startWeekday: number; days: number };

// Fecha de hoy en Chile (AAAA-MM-DD): los días anteriores no se pueden reservar.
function hoyChile() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' });
}

function isoDe(y: number, m: number, d: number) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function msDe(fecha: string) {
  const [y, m, d] = fecha.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

// Los meses que se pueden reservar: desde el mes actual, siempre al día.
function mesesDesde(hoy: string): Mes[] {
  const [y0, m0] = hoy.split('-').map(Number);
  const meses: Mes[] = [];
  for (let i = 0; i < MESES_VISIBLES; i++) {
    const primero = new Date(Date.UTC(y0, m0 - 1 + i, 1));
    const y = primero.getUTCFullYear();
    const m = primero.getUTCMonth() + 1;
    meses.push({
      y,
      m,
      label: `${NOMBRES_MES[m - 1]} ${y}`,
      startWeekday: (primero.getUTCDay() + 6) % 7, // lunes = 0
      days: new Date(Date.UTC(y, m, 0)).getUTCDate(),
    });
  }
  return meses;
}

const WEEKDAY_LABELS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

const CARD = 'bg-white rounded-2xl p-6 md:p-7 shadow-[0_20px_40px_rgba(29,27,22,0.05)] flex flex-col gap-4';

function sumarDias(fecha: DateCell, dias: number): DateCell {
  return new Date(msDe(fecha) + dias * DAY_MS).toISOString().slice(0, 10);
}

function fmtNoches(n: number) {
  return `${n} ${n === 1 ? 'noche' : 'noches'}`;
}

function nochesEntre(a: DateCell, b: DateCell) {
  return Math.round((msDe(b) - msDe(a)) / DAY_MS);
}

function fmtCLP(n: number) {
  return '$' + n.toLocaleString('es-CL');
}

// "2026-12-05" -> "5 dic 2026"
function fmtDia(fecha: string) {
  const [y, m, d] = fecha.split('-').map(Number);
  return `${d} ${NOMBRES_MES[m - 1].slice(0, 3).toLowerCase()} ${y}`;
}

export default function ReservarPage() {
  // La reserva es de una sola Tiny: las dos fechas se eligen siempre en los campos de esa Tiny.
  const [cabin, setCabin] = useState<Cabin>('naciente');
  const [checkIn, setCheckIn] = useState<DateCell | null>(null);
  const [checkOut, setCheckOut] = useState<DateCell | null>(null);
  const [hover, setHover] = useState<DateCell | null>(null);
  const [abierto, setAbierto] = useState<CalendarioAbierto | null>(null);
  // Tiny a la que el huésped quiere cambiarse cuando ya tenía fechas en la otra (se le pregunta antes)
  const [cambioA, setCambioA] = useState<Cabin | null>(null);
  const calendarioRef = useRef<HTMLDivElement>(null);
  const resumenRef = useRef<HTMLDivElement>(null);
  // La página se genera de antemano: la fecha de hoy se toma del navegador sin descuadrar la carga
  const hoy = useSyncExternalStore(() => () => {}, hoyChile, hoyChile);
  const MONTHS = useMemo(() => mesesDesde(hoy), [hoy]);
  // Mes que muestra el calendario desplegado (índice en MONTHS)
  const [mesVista, setMesVista] = useState(0);
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [blocked, setBlocked] = useState<Record<Cabin, Set<string>>>({ naciente: new Set(), poniente: new Set() });
  const [disponibilidadError, setDisponibilidadError] = useState(false);
  const [loadingAvailability, setLoadingAvailability] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [quote, setQuote] = useState<{ key: string; data: Cotizacion } | null>(null);
  const [quoteErrorKey, setQuoteErrorKey] = useState('');
  const [guests, setGuests] = useState<Huespedes>({ adultos: 1, ninos: 0, bebes: 0, mascotas: 0 });
  const [capacidad, setCapacidad] = useState<Record<Cabin, Capacidad>>(CAPACIDAD_INICIAL);
  const [minNoches, setMinNoches] = useState(1);
  useEffect(() => {
    let cancelled = false;
    fetch('/api/precios')
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data.capacidad) setCapacidad(data.capacidad);
        if (!cancelled && Number.isInteger(data.minNoches) && data.minNoches >= 1) setMinNoches(data.minNoches);
      })
      .catch(() => {
        // si falla, se usa la capacidad por defecto
      });
    (async () => {
      try {
        const res = await fetch('/api/disponibilidad');
        if (!res.ok) throw new Error('disponibilidad');
        const data = await res.json();
        const next: Record<Cabin, Set<string>> = { naciente: new Set(), poniente: new Set() };
        for (const b of (data.bloqueos || []) as BloqueoApi[]) {
          if (!next[b.cabana_id]) continue;
          // fecha_fin es el día de salida: esa noche queda libre
          for (let ms = msDe(b.fecha_inicio); ms < msDe(b.fecha_fin); ms += DAY_MS) {
            next[b.cabana_id].add(new Date(ms).toISOString().slice(0, 10));
          }
        }
        if (!cancelled) setBlocked(next);
      } catch {
        // No se muestra un calendario "todo libre" sin avisar: el servidor igual revisa las fechas al pagar
        if (!cancelled) setDisponibilidadError(true);
      } finally {
        if (!cancelled) setLoadingAvailability(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Hay una noche libre si no está ocupada y no ha pasado
  const nocheLibre = (c: Cabin, fecha: DateCell) => fecha >= hoy && !blocked[c].has(fecha);

  // Se puede llegar un día si desde ahí caben las noches mínimas
  const sirveLlegada = (c: Cabin, fecha: DateCell) => {
    for (let i = 0; i < minNoches; i++) if (!nocheLibre(c, sumarDias(fecha, i))) return false;
    return true;
  };

  // Se puede salir un día si todas las noches anteriores están libres. El día de salida sí puede ser
  // el día en que llega otro huésped, porque esa noche ya no se usa.
  const sirveSalida = (c: Cabin, fecha: DateCell) => {
    if (!checkIn || fecha <= checkIn || nochesEntre(checkIn, fecha) < minNoches) return false;
    for (let f = checkIn; f < fecha; f = sumarDias(f, 1)) if (!nocheLibre(c, f)) return false;
    return true;
  };

  // La reserva pasa a la otra Tiny: se limpian las fechas y se ajustan los huéspedes a su capacidad
  const cambiarCabana = (c: Cabin) => {
    setCabin(c);
    setCheckIn(null);
    setCheckOut(null);
    setHover(null);
    const cp = capacidad[c];
    setGuests((g) => {
      const adultos = Math.min(g.adultos, cp.maxAdultos, cp.maxHuespedes);
      return {
        adultos,
        ninos: Math.min(g.ninos, cp.maxNinos, cp.maxHuespedes - adultos),
        bebes: Math.min(g.bebes, cp.maxBebes),
        mascotas: Math.min(g.mascotas, cp.maxMascotas),
      };
    });
  };

  const borrarFechas = () => {
    setCheckIn(null);
    setCheckOut(null);
    setHover(null);
    setAbierto(null);
  };

  const abrirCalendario = (c: Cabin, campo: Campo) => {
    setHover(null);
    // Ya hay fechas en la otra Tiny: se pregunta antes de perderlas
    if (c !== cabin && checkIn) {
      setAbierto(null);
      setCambioA(c);
      return;
    }
    setCambioA(null);
    if (abierto?.cabin === c && abierto.campo === campo) {
      setAbierto(null);
      return;
    }
    if (c !== cabin) cambiarCabana(c);
    const ref = checkIn ?? hoy;
    setMesVista(Math.max(0, MONTHS.findIndex((m) => ref.startsWith(isoDe(m.y, m.m, 1).slice(0, 7)))));
    setAbierto({ cabin: c, campo });
  };

  const confirmarCambio = (c: Cabin) => {
    cambiarCabana(c);
    setCambioA(null);
    setMesVista(0);
    setAbierto({ cabin: c, campo: 'llegada' });
  };

  const elegirDia = (fecha: DateCell) => {
    if (!abierto) return;
    setHover(null);
    if (abierto.campo === 'llegada') {
      setCheckIn(fecha);
      setCheckOut(null);
      setAbierto({ cabin: abierto.cabin, campo: 'salida' });
    } else {
      setCheckOut(fecha);
      setAbierto(null);
    }
  };

  // El calendario desplegado se cierra con Escape o al tocar fuera, y se asoma completo en la pantalla
  useEffect(() => {
    if (!abierto) return;
    calendarioRef.current?.scrollIntoView({ block: 'nearest' });
    const alTocar = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest('[data-fechas]')) setAbierto(null);
    };
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAbierto(null);
    };
    document.addEventListener('pointerdown', alTocar);
    document.addEventListener('keydown', alTeclear);
    return () => {
      document.removeEventListener('pointerdown', alTocar);
      document.removeEventListener('keydown', alTeclear);
    };
  }, [abierto]);

  const nights = useMemo(() => {
    if (!checkIn || !checkOut) return 0;
    return nochesEntre(checkIn, checkOut);
  }, [checkIn, checkOut]);

  const fechaInicioISO = checkIn ?? '';
  const fechaFinISO = checkOut ?? '';
  const cap = capacidad[cabin];
  const quoteKey = checkIn && checkOut ? `${fechaInicioISO}|${fechaFinISO}|${cabin}|${guests.adultos}|${guests.ninos}|${guests.bebes}|${guests.mascotas}` : '';

  const cambiarHuespedes = (campo: keyof Huespedes, delta: number) => {
    setGuests((g) => {
      const next = { ...g, [campo]: Math.max(campo === 'adultos' ? 1 : 0, g[campo] + delta) };
      if (next.adultos + next.ninos > cap.maxHuespedes || next.adultos > cap.maxAdultos || next.ninos > cap.maxNinos || next.bebes > cap.maxBebes || next.mascotas > cap.maxMascotas) return g;
      return next;
    });
  };

  // El precio se calcula en el servidor (base, fin de semana, tarifas por fecha y descuento)
  useEffect(() => {
    if (!quoteKey) return;
    let cancelled = false;
    const [fechaInicio, fechaFin, cabanaId, adultos, ninos, bebes, mascotas] = quoteKey.split('|');
    fetch('/api/precios/calcular', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fechaInicio,
        fechaFin,
        cabanaId,
        huespedes: { adultos: Number(adultos), ninos: Number(ninos), bebes: Number(bebes), mascotas: Number(mascotas) },
      }),
    })
      .then((res) => {
        if (!res.ok) throw new Error('precio');
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        setQuote({ key: quoteKey, data });
        setQuoteErrorKey('');
      })
      .catch(() => {
        if (!cancelled) setQuoteErrorKey(quoteKey);
      });
    return () => {
      cancelled = true;
    };
  }, [quoteKey]);

  const cotizacion = quote && quote.key === quoteKey ? quote.data : null;
  const total = cotizacion?.total ?? 0;

  // Lo primero que falta para poder pagar (se muestra bajo el botón)
  const falta = !checkIn
    ? 'Falta tu fecha de llegada.'
    : !checkOut
      ? 'Falta tu fecha de salida.'
      : quoteErrorKey === quoteKey
        ? 'No pudimos calcular el total. Recarga la página o elige otras fechas.'
        : !cotizacion
          ? 'Calculando el total…'
          : !guestName.trim()
            ? 'Falta tu nombre.'
            : !/^\S+@\S+\.\S+$/.test(guestEmail.trim())
              ? 'Falta un correo electrónico válido.'
              : '';

  const canSubmit = !falta && !submitting;

  async function handlePagar() {
    if (!checkIn || !checkOut || !guestName || !guestEmail) return;
    setSubmitting(true);
    setSubmitError('');
    try {
      const fechaInicio = fechaInicioISO;
      const fechaFin = fechaFinISO;
      const res = await fetch('/api/flow/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cabanaId: cabin,
          fechaInicio,
          fechaFin,
          huespedes: guests,
          nombre: guestName,
          email: guestEmail,
          telefono: guestPhone || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || 'No pudimos iniciar el pago. Intenta nuevamente.');
        setSubmitting(false);
        return;
      }
      trackPixel('InitiateCheckout', { value: total, currency: 'CLP', num_items: nights });
      try { sessionStorage.setItem('tp_total_reserva', String(total)); } catch {}
      window.location.href = data.redirectUrl;
    } catch {
      setSubmitError('No pudimos conectar con el sistema de pago. Intenta nuevamente.');
      setSubmitting(false);
    }
  }

  // Calendario desplegado bajo los campos de una Tiny
  function renderCalendario(c: Cabin, campo: Campo) {
    const month = MONTHS[mesVista];
    const esSalida = campo === 'salida';
    const fin = checkOut ?? (esSalida && checkIn && hover && hover > checkIn ? hover : null);
    return (
      <div
        ref={calendarioRef}
        role="dialog"
        aria-label={`${esSalida ? 'Fecha de salida' : 'Fecha de llegada'} en ${CABIN_LABEL[c]}`}
        className={`absolute top-full mt-2 z-20 w-full sm:w-[352px] scroll-mb-4 bg-white border border-[#dcd0bf] rounded-2xl p-4 shadow-[0_18px_44px_rgba(29,27,22,0.2)] ${esSalida ? 'right-0' : 'left-0'}`}
      >
        <div className="font-bold text-[#001f14] mb-2">{esSalida ? 'Elige tu día de salida' : 'Elige tu día de llegada'}</div>
        <div className="flex items-center justify-between mb-2">
          <button type="button" aria-label="Mes anterior" disabled={mesVista === 0} onClick={() => setMesVista((v) => v - 1)} className="w-10 h-10 rounded-full bg-[#eee7da] text-[#001f14] flex items-center justify-center disabled:opacity-40">
            <ChevronLeft size={18} />
          </button>
          <div className="text-[15px] font-bold text-[#001f14]" aria-live="polite">{month.label}</div>
          <button type="button" aria-label="Mes siguiente" disabled={mesVista === MONTHS.length - 1} onClick={() => setMesVista((v) => v + 1)} className="w-10 h-10 rounded-full bg-[#eee7da] text-[#001f14] flex items-center justify-center disabled:opacity-40">
            <ChevronRight size={18} />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-y-0.5 text-center" onMouseLeave={() => setHover(null)}>
          {WEEKDAY_LABELS.map((wd, i) => (
            <div key={i} className="text-xs font-bold text-[#6b6458] pb-1">{wd}</div>
          ))}
          {Array.from({ length: month.startWeekday }, (_, i) => <span key={`b${i}`} />)}
          {Array.from({ length: month.days }, (_, i) => {
            const fecha = isoDe(month.y, month.m, i + 1);
            const sirve = esSalida ? sirveSalida(c, fecha) : sirveLlegada(c, fecha);
            const extremo = fecha === checkIn || fecha === checkOut;
            const enRango = !!checkIn && !!fin && fecha > checkIn && fecha < fin;
            const estilo = extremo
              ? 'rounded-full bg-[#111111] text-white font-bold'
              : enRango
                ? 'bg-[#f3ede4] text-[#111111] font-medium'
                : sirve
                  ? 'rounded-full text-[#111111] font-medium hover:shadow-[inset_0_0_0_1.5px_#111111]'
                  : 'text-[#a89d8b] line-through cursor-not-allowed';
            return (
              <button key={fecha} type="button" disabled={!sirve} aria-label={fmtDia(fecha)} aria-pressed={extremo} onClick={() => elegirDia(fecha)} onMouseEnter={() => setHover(sirve ? fecha : null)} className={`h-10 text-sm ${estilo}`}>
                {i + 1}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // Cada Tiny: su foto arriba y sus campos de llegada y salida abajo
  function renderTiny(c: Cabin) {
    const activa = c === cabin && !!checkIn;
    const campos: { campo: Campo; titulo: string; fecha: DateCell | null; vacio: string; bloqueado: boolean }[] = [
      { campo: 'llegada', titulo: 'Check-in', fecha: activa ? checkIn : null, vacio: 'Elegir fecha', bloqueado: false },
      { campo: 'salida', titulo: 'Check-out', fecha: activa ? checkOut : null, vacio: activa ? 'Elegir fecha' : 'Primero la llegada', bloqueado: !activa },
    ];
    return (
      <section key={c} aria-label={CABIN_LABEL[c]} className={`bg-white rounded-2xl shadow-[0_20px_40px_rgba(29,27,22,0.05)] flex flex-col ${activa ? 'ring-2 ring-[#163428]' : ''}`}>
        <div className="relative h-52 md:h-72 xl:h-80 rounded-t-2xl overflow-hidden">
          <Image src={CABIN_FOTO[c]} alt={CABIN_LABEL[c]} fill preload={c === 'naciente'} sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
        </div>
        <div className="p-5 md:p-7 flex flex-col gap-4">
          <h2 className="font-serif text-2xl text-[#001f14]">{CABIN_LABEL[c]}</h2>
          <div data-fechas className="relative grid grid-cols-2 gap-3">
            {campos.map((f) => {
              const desplegado = abierto?.cabin === c && abierto.campo === f.campo;
              return (
                <button
                  key={f.campo}
                  type="button"
                  disabled={f.bloqueado}
                  aria-haspopup="dialog"
                  aria-expanded={desplegado}
                  onClick={() => abrirCalendario(c, f.campo)}
                  className={`text-left rounded-xl border-[1.5px] px-3.5 py-3 flex flex-col disabled:bg-[#f5f0e6] disabled:border-[#dcd0bf] disabled:cursor-not-allowed ${desplegado ? 'border-[#163428] ring-1 ring-[#163428]' : 'border-[#b9ab95]'}`}
                >
                  <span className="text-xs font-bold text-secondary">{f.titulo}</span>
                  <span className={f.bloqueado ? 'text-sm text-[#6b6458]' : 'text-base font-semibold text-[#111111]'}>{f.fecha ? fmtDia(f.fecha) : f.vacio}</span>
                </button>
              );
            })}
            {abierto?.cabin === c && renderCalendario(c, abierto.campo)}
          </div>
          {cambioA === c ? (
            <div role="alert" className="bg-secondary-fixed text-on-secondary-fixed rounded-xl p-4 text-sm">
              Ya elegiste fechas en {CABIN_CORTO[cabin]}. Si sigues, tu reserva pasará a {CABIN_CORTO[c]} y elegirás las fechas de nuevo.
              <div className="flex flex-wrap gap-2.5 mt-3">
                <button type="button" onClick={() => confirmarCambio(c)} className="rounded-lg bg-[#163428] text-white font-semibold px-4 py-2.5 hover:opacity-90">Cambiar a {CABIN_CORTO[c]}</button>
                <button type="button" onClick={() => setCambioA(null)} className="rounded-lg bg-white text-[#111111] font-semibold px-4 py-2.5">Seguir con {CABIN_CORTO[cabin]}</button>
              </div>
            </div>
          ) : activa && checkOut ? (
            <div className="flex items-center justify-between flex-wrap gap-3 min-h-11">
              <span className="text-sm">
                <b>{fmtNoches(nights)}</b>
                <button type="button" onClick={borrarFechas} className="ml-3 py-2 underline font-semibold text-[#3a3a3a]">Borrar fechas</button>
              </span>
              <button type="button" onClick={() => resumenRef.current?.scrollIntoView()} className="rounded-lg bg-[#163428] text-white font-semibold px-5 py-2.5 hover:opacity-90">Continuar</button>
            </div>
          ) : (
            <div className="flex items-center min-h-11 text-sm text-[#3a3a3a]">{activa ? 'Ahora elige tu día de salida.' : 'Elige tu día de llegada para empezar.'}</div>
          )}
        </div>
      </section>
    );
  }

  return (
    <div className="min-h-screen bg-surface text-on-surface font-sans flex flex-col">
      <SiteHeader />
      <div className="max-w-[1500px] mx-auto px-5 md:px-8 py-14 md:py-20 w-full flex-1">
        <div className="mb-8">
          <div className="text-xs tracking-[2px] uppercase text-secondary font-semibold mb-2">Tiny Puertecillo</div>
          <h1 className="font-serif text-3xl md:text-4xl text-[#001f14] mb-2">Reserva tu Tiny en Puertecillo</h1>
          <p className="text-[#3a3a3a] text-sm md:text-base">Elige tus fechas en la Tiny que prefieras y paga en línea de forma segura con Flow.</p>
        </div>

        <div className="flex items-center gap-x-5 gap-y-1 flex-wrap text-xs text-secondary mb-4">
          {minNoches > 1 && <span className="text-[#6b6458]">Estadía mínima: {minNoches} noches</span>}
          {loadingAvailability && <span className="text-[#6b6458]">Cargando disponibilidad…</span>}
          {disponibilidadError && <span className="text-red-600">No pudimos cargar las fechas ocupadas. Recarga la página; la disponibilidad se confirma al pagar.</span>}
        </div>

        {/* Una Tiny al lado de la otra; en el celular, una bajo la otra */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          {CABINS.map((c) => renderTiny(c))}
        </div>

        {/* Debajo: resumen y huéspedes a la izquierda, total y pago a la derecha, del mismo tamaño */}
        <div ref={resumenRef} className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-8 items-stretch">
          <div className={`${CARD} h-full`}>
            <h2 className="font-serif text-xl text-[#001f14]">Resumen de tu reserva</h2>

            <div className="flex flex-col gap-2.5 pb-3.5">
              <div className="flex justify-between text-sm"><span className="text-[#3a3a3a]">Cabaña</span><span className="font-semibold">{checkIn ? CABIN_LABEL[cabin] : '—'}</span></div>
              <div className="flex justify-between text-sm"><span className="text-[#3a3a3a]">Check-in</span><span className="font-semibold">{checkIn ? fmtDia(checkIn) : '—'}</span></div>
              <div className="flex justify-between text-sm"><span className="text-[#3a3a3a]">Check-out</span><span className="font-semibold">{checkOut ? fmtDia(checkOut) : '—'}</span></div>
              <div className="flex justify-between text-sm"><span className="text-[#3a3a3a]">Noches</span><span className="font-semibold">{nights}</span></div>
            </div>

            <div className="h-px bg-[#eee7da]" />

            <div className="flex flex-col gap-3 py-1">
              <div className="text-[11px] uppercase tracking-wide text-secondary font-bold">Huéspedes</div>
              {([
                { campo: 'adultos', titulo: 'Adultos', detalle: 'Edad: 13 o más', min: 1, max: Math.min(cap.maxAdultos, cap.maxHuespedes - guests.ninos) },
                { campo: 'ninos', titulo: 'Niños', detalle: 'De 2 a 12 años', min: 0, max: Math.min(cap.maxNinos, cap.maxHuespedes - guests.adultos) },
                { campo: 'bebes', titulo: 'Bebés', detalle: 'Menos de 2 años', min: 0, max: cap.maxBebes },
                { campo: 'mascotas', titulo: 'Mascotas', detalle: `Máximo ${cap.maxMascotas}`, min: 0, max: cap.maxMascotas },
              ] as { campo: keyof Huespedes; titulo: string; detalle: string; min: number; max: number }[]).map((row) => (
                <div key={row.campo} className="flex items-center justify-between">
                  <div className="flex flex-col">
                    <span className="text-sm font-semibold text-[#001f14]">{row.titulo}</span>
                    <span className="text-xs text-[#8a8a8a]">{row.detalle}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button type="button" aria-label={`Quitar ${row.titulo}`} disabled={guests[row.campo] <= row.min} onClick={() => cambiarHuespedes(row.campo, -1)} className="w-8 h-8 rounded-full bg-[#eee7da] text-[#001f14] font-bold disabled:opacity-40">−</button>
                    <span className="w-5 text-center text-sm font-semibold">{guests[row.campo]}</span>
                    <button type="button" aria-label={`Agregar ${row.titulo}`} disabled={guests[row.campo] >= row.max} onClick={() => cambiarHuespedes(row.campo, 1)} className="w-8 h-8 rounded-full bg-[#eee7da] text-[#001f14] font-bold disabled:opacity-40">+</button>
                  </div>
                </div>
              ))}
              <div className="text-[11px] text-[#8a8a8a]">Máximo {cap.maxHuespedes} huéspedes (adultos y niños; hasta {cap.maxAdultos} adultos y {cap.maxNinos} {cap.maxNinos === 1 ? 'niño' : 'niños'}).</div>
            </div>
          </div>

          <div className={`${CARD} h-full`}>
            <h2 className="font-serif text-xl text-[#001f14]">Tu precio y pago</h2>

            {cotizacion && (cotizacion.extrasTotal > 0 || cotizacion.descuento > 0) && (
              <div className="flex flex-col gap-2 pt-2">
                <div className="flex justify-between text-sm"><span className="text-[#3a3a3a]">{cotizacion.noches} {cotizacion.noches === 1 ? 'noche' : 'noches'}</span><span className="font-semibold">{fmtCLP(cotizacion.subtotalNoches)}</span></div>
                {cotizacion.extrasDetalle.filter((e) => e.monto > 0).map((e) => (
                  <div key={e.tipo} className="flex justify-between text-sm"><span className="text-[#3a3a3a]">{EXTRA_LABEL[e.tipo]} × {e.cantidad}</span><span className="font-semibold">{fmtCLP(e.monto)}</span></div>
                ))}
              </div>
            )}

            {cotizacion && cotizacion.descuento > 0 && (
              <div className="flex flex-col gap-2">
                <div className="flex justify-between text-sm"><span className="text-[#3a3a3a]">Subtotal</span><span className="font-semibold">{fmtCLP(cotizacion.subtotal)}</span></div>
                <div className="flex justify-between text-sm"><span className="text-[#3a3a3a]">Descuento {cotizacion.descuentoPct}%</span><span className="font-semibold text-[#2b4c3f]">−{fmtCLP(cotizacion.descuento)}</span></div>
              </div>
            )}

            <div className="flex justify-between pt-2">
              <span className="font-serif text-base">Total a pagar</span>
              <span className="font-serif text-2xl text-[#2b4c3f] font-semibold">{fmtCLP(total)}</span>
            </div>

            <div className="h-px bg-[#eee7da] my-1.5" />

            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[11px] uppercase tracking-wide text-secondary font-bold">Nombre completo</label>
                <input
                  type="text"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Nombre y apellido"
                  className="border-0 border-b-2 border-[#dcd0bf] py-2 px-0.5 text-sm bg-transparent outline-none focus:border-[#001f14]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] uppercase tracking-wide text-secondary font-bold">Correo electrónico</label>
                <input
                  type="email"
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                  placeholder="tucorreo@ejemplo.com"
                  className="border-0 border-b-2 border-[#dcd0bf] py-2 px-0.5 text-sm bg-transparent outline-none focus:border-[#001f14]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] uppercase tracking-wide text-secondary font-bold">Celular</label>
                <input
                  type="tel"
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  placeholder="+56 9 1234 5678"
                  className="border-0 border-b-2 border-[#dcd0bf] py-2 px-0.5 text-sm bg-transparent outline-none focus:border-[#001f14]"
                />
              </div>
            </div>

            <div className="mt-auto flex flex-col gap-3 pt-2">
              <button
                onClick={handlePagar}
                disabled={!canSubmit}
                className={`text-center rounded-lg py-4 px-6 text-[15px] font-semibold transition-opacity ${
                  canSubmit ? 'bg-[#163428] text-white hover:opacity-90' : 'bg-[#dcd0bf] text-[#4d463b] cursor-not-allowed'
                }`}
              >
                {submitting ? 'Redirigiendo a Flow…' : 'Pagar con Flow'}
              </button>
              {falta && <div role="status" className="text-sm font-semibold text-secondary text-center">{falta}</div>}
              {submitError && <div className="text-[12px] text-red-600 text-center">{submitError}</div>}
              <div className="text-[11px] text-[#8a8a8a] text-center">
                Pago 100% seguro procesado por Flow. Aceptamos tarjetas de crédito, débito y transferencia.
              </div>
            </div>
          </div>
        </div>
      </div>
      <SiteFooter />
    </div>
  );
}
