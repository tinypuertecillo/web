import type { Metadata } from "next";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { WHATSAPP_URL } from "@/lib/links";

const TITLE = "Qué hacer en Puertecillo: surf, miradores y playas";
const DESCRIPTION =
  "Qué hacer en Puertecillo, Navidad: surf y kitesurf, el mirador de la Polcura, el columpio, Los Arcos y Matanzas, todos a minutos de nuestras cabañas Tiny House.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "https://tinypuertecillo.cl/que-hacer-en-puertecillo" },
  openGraph: {
    type: "article",
    locale: "es_CL",
    url: "https://tinypuertecillo.cl/que-hacer-en-puertecillo",
    title: TITLE,
    description: DESCRIPTION,
    images: ["https://tinypuertecillo.cl/hero/foto_01.jpg"],
  },
};

const LUGARES = [
  {
    nombre: "Mirador de la Polcura",
    tiempo: "19 min",
    foto: "/grilla/INSUMO-1783886578043-0.webp",
    texto:
      "Un mirador sobre el acantilado, perfecto para ver el atardecer y las vistas abiertas al océano.",
  },
  {
    nombre: "Los Arcos",
    tiempo: "22 min",
    foto: "/grilla/INSUMO-1783886297075-0.webp",
    texto:
      "Formaciones rocosas naturales esculpidas por el mar, a las que se llega con una caminata por la playa.",
  },
  {
    nombre: "El columpio",
    tiempo: "25 min",
    foto: "/grilla/INSUMO-1783889773131-0.webp",
    texto:
      "Se llega por un sendero de madera de 700 metros desde el mirador. El columpio cuelga sobre el acantilado, frente al océano Pacífico.",
  },
  {
    nombre: "Matanzas",
    tiempo: "35 min",
    foto: "/grilla/INSUMO-1783890743723-0.webp",
    texto:
      "Zona conocida por el windsurf y por la comida de mar. Es una buena opción para una salida de un día.",
  },
];

export default function QueHacerEnPuertecillo() {
  return (
    <>
      <SiteHeader />
      <main className="flex-grow bg-[#f9f3ea] dark:bg-[#1d1b16]/40">
        <article className="max-w-4xl mx-auto px-8 py-20">
          <h1 className="font-serif text-primary text-4xl md:text-6xl leading-tight tracking-tight mb-6">
            Qué hacer en Puertecillo
          </h1>
          <p className="font-sans text-on-surface-variant text-lg md:text-xl leading-relaxed mb-12">
            Nuestras cabañas Tiny House están en el Condominio Los Pimientos, Camino a Tumán, a 15 minutos de la playa de
            Puertecillo y de su famosa ola. Estos son los lugares que puedes visitar desde aquí.
          </p>

          <h2 className="font-serif text-primary text-3xl md:text-4xl mb-4">Surf y kitesurf</h2>
          <p className="font-sans text-on-surface-variant text-base md:text-lg leading-relaxed mb-12">
            Puertecillo es una de las rompientes más constantes del Pacífico Sur. Su ola izquierda rompe alineada al
            acantilado y atrae a surfistas de todo el país. Por las tardes, cuando entra el viento sur, la bahía sirve
            también para el kitesurf y el windsurf.
          </p>

          <h2 className="font-serif text-primary text-3xl md:text-4xl mb-6">Miradores, playas y paseos cerca de las cabañas</h2>
          <div className="grid gap-8 md:grid-cols-2 mb-12">
            {LUGARES.map((l) => (
              <section key={l.nombre} className="rounded-2xl overflow-hidden bg-[#f3ede4] dark:bg-[#163428]/40">
                <img
                  src={l.foto}
                  alt={`${l.nombre}, cerca de Puertecillo`}
                  width={800}
                  height={600}
                  className="w-full aspect-[4/3] object-cover"
                  loading="lazy"
                  decoding="async"
                />
                <div className="p-6">
                  <h3 className="font-serif text-primary text-2xl mb-1">{l.nombre}</h3>
                  <p className="font-label text-xs uppercase tracking-widest text-[#964828] font-bold mb-3">
                    A {l.tiempo} de las cabañas
                  </p>
                  <p className="font-sans text-on-surface-variant text-base leading-relaxed">{l.texto}</p>
                </div>
              </section>
            ))}
          </div>

          <h2 className="font-serif text-primary text-3xl md:text-4xl mb-4">Antes de viajar</h2>
          <p className="font-sans text-on-surface-variant text-base md:text-lg leading-relaxed mb-4">
            Desde Santiago son unas 3 horas, pasando por Litueche, un buen lugar para abastecerse antes de llegar. En la
            zona no hay grandes comercios: lo más cercano es Pupuya, además de los pequeños negocios típicos del campo.
            Hay señal de internet para celulares.
          </p>
          <p className="font-sans text-on-surface-variant text-base md:text-lg leading-relaxed mb-12">
            Cuida el agua y lleva tu basura de vuelta, así mantenemos limpio el bosque.
          </p>

          <div className="flex flex-wrap gap-4">
            <a
              href="/reservar"
              className="inline-flex items-center rounded-full bg-[#163428] text-[#fff9ef] px-8 py-3 font-label text-sm tracking-wide hover:opacity-90 transition-opacity"
            >
              Reservar una cabaña
            </a>
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center rounded-full border border-[#163428] text-[#163428] dark:text-[#fff9ef] dark:border-[#fff9ef] px-8 py-3 font-label text-sm tracking-wide hover:opacity-80 transition-opacity"
            >
              Consultar por WhatsApp
            </a>
          </div>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
