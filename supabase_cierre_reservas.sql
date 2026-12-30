-- Cierre de reservas: control interno de pago, boleta, banco y factura del canal por cada reserva.
-- Pegar en Supabase > SQL Editor ANTES de publicar este cambio. Es seguro repetirlo.
-- Crea una tabla nueva; no cambia ni borra nada de lo que ya existe.

create table if not exists public.cierre_reservas (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  canal text not null check (canal in ('web', 'airbnb', 'booking', 'otro')),
  codigo text not null,                 -- número de reserva del canal (o del sitio)
  situacion text not null default 'vigente' check (situacion in ('vigente', 'cancelada', 'no_presentada')),
  huesped text not null,
  cabana text not null check (cabana in ('naciente', 'poniente', 'ambas')),
  reservado_el date,
  llegada date not null,
  salida date not null,
  monto integer check (monto >= 0),     -- lo que pagó el huésped, con IVA
  medio_pago text check (medio_pago in ('airbnb', 'flow', 'transferencia', 'otro')),
  pagado_el date,
  boleta_folio text,
  boleta_fecha date,
  boleta_monto integer check (boleta_monto >= 0),
  comision integer check (comision >= 0),
  doc_numero text,                      -- factura exenta del canal
  doc_fecha date,
  doc_monto integer check (doc_monto >= 0),  -- parte de la factura que corresponde a esta reserva
  doc_total integer check (doc_total >= 0),  -- total de la factura
  doc_respaldo text check (doc_respaldo in ('sii', 'archivo')),
  comision_pagada_el date,
  comision_cargo text,                  -- cómo se ubica el pago en la cuenta de Tiny
  flow_comision integer check (flow_comision >= 0),
  flow_documento text,
  banco_monto integer check (banco_monto >= 0),
  banco_fecha date,
  notas text,
  cerrada_el timestamptz,
  unique (canal, codigo),
  check (salida > llegada)
);

-- Datos de huéspedes: solo entra el servidor, nunca la llave pública
alter table public.cierre_reservas enable row level security;
revoke all on public.cierre_reservas from anon, authenticated;
