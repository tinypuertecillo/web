import React from 'react';
import { WhatsAppIcon } from './icons';
import { PlatformLogos, SocialLogos } from './PlataformasYRedes';
import { WHATSAPP_URL } from '@/lib/links';

export default function SiteFooter() {
  return (
    <footer className="relative w-full pt-20 pb-24 px-8 bg-[#f3ede4] dark:bg-[#163428] overflow-hidden">
      <div
        className="absolute top-0 left-0 right-0 h-[3px]"
        style={{ background: 'linear-gradient(90deg, #964828, #163428, #964828)' }}
      />
      <div className="relative grid grid-cols-1 md:grid-cols-[1.4fr_1fr_1fr] gap-14 md:gap-10 max-w-7xl mx-auto w-full items-start text-center md:text-left">
        <div className="flex flex-col items-center md:items-start gap-6">
          <img
            src="/logo/logo_negro_clean.png"
            alt="Tiny Puertecillo Logo"
            className="h-28 w-auto object-contain dark:invert -ml-1"
            width={4000}
            height={2769}
            loading="lazy"
            decoding="async"
          />
          <p className="text-[#1d1b16] dark:text-[#f9f3ea] font-body text-[15px] opacity-70 max-w-xs leading-relaxed">
            Experiencias arquitectónicas en el borde costero chileno, entre el bosque y el mar.
          </p>
          <div className="hidden md:flex items-center gap-3 flex-wrap justify-center">
<PlatformLogos size="sm" />
          </div>
        </div>
        <div className="flex flex-col items-center md:items-start gap-4">
          <p className="font-label text-xs uppercase tracking-widest text-[#964828] dark:text-[#e8b79e] font-bold">Navegación</p>
          <div className="flex flex-col items-center md:items-start gap-3">
            <a className="text-[#1d1b16] dark:text-[#f9f3ea] opacity-75 hover:opacity-100 hover:text-[#964828] dark:hover:text-[#fff9ef] transition-all font-label text-sm" href="/">Inicio</a>
            <a className="text-[#1d1b16] dark:text-[#f9f3ea] opacity-75 hover:opacity-100 hover:text-[#964828] dark:hover:text-[#fff9ef] transition-all font-label text-sm" href="/#lienzo">Las Tiny</a>
            <a className="text-[#1d1b16] dark:text-[#f9f3ea] opacity-75 hover:opacity-100 hover:text-[#964828] dark:hover:text-[#fff9ef] transition-all font-label text-sm" href="/reservar">Reservar</a>
            <a className="text-[#1d1b16] dark:text-[#f9f3ea] opacity-75 hover:opacity-100 hover:text-[#964828] dark:hover:text-[#fff9ef] transition-all font-label text-sm" href="/#contacto">Contacto</a>
            <a className="text-[#1d1b16] dark:text-[#f9f3ea] opacity-75 hover:opacity-100 hover:text-[#964828] dark:hover:text-[#fff9ef] transition-all font-label text-sm" href="/que-hacer-en-puertecillo">Qué hacer en Puertecillo</a>
          </div>
        </div>
        <div className="flex flex-col items-center md:items-start gap-4">
          <p className="font-label text-xs uppercase tracking-widest text-[#964828] dark:text-[#e8b79e] font-bold">Legal &amp; Social</p>
          <div className="flex flex-col items-center md:items-start gap-3">
            <a className="text-[#1d1b16] dark:text-[#f9f3ea] opacity-75 hover:opacity-100 hover:text-[#964828] dark:hover:text-[#fff9ef] transition-all font-label text-sm" href="/">Privacidad</a>
            <a className="text-[#1d1b16] dark:text-[#f9f3ea] opacity-75 hover:opacity-100 hover:text-[#964828] dark:hover:text-[#fff9ef] transition-all font-label text-sm" href="/">Términos</a>
            <a className="text-[#1d1b16] dark:text-[#f9f3ea] opacity-75 hover:opacity-100 hover:text-[#964828] dark:hover:text-[#fff9ef] transition-all font-label text-sm" href="/">Sustentabilidad</a>
          </div>
          <div className="flex flex-col items-center md:items-start gap-3 pt-1">
              <div className="flex items-center gap-3 pb-2">
                <SocialLogos size="md" />
              </div>
            <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" className="text-[#1d1b16] dark:text-[#f9f3ea] opacity-75 hover:opacity-100 hover:text-[#964828] dark:hover:text-[#fff9ef] transition-all font-label text-sm inline-flex items-center gap-2">
              <WhatsAppIcon className="w-4 h-4" />
              WhatsApp
            </a>
          </div>
        </div>
      </div>
      <div className="relative flex md:hidden justify-center mt-10">
        <div className="flex items-center gap-3 flex-wrap justify-center">
<PlatformLogos size="sm" />
        </div>
      </div>
      <div className="relative max-w-7xl mx-auto w-full mt-14 pt-6 border-t border-[#1d1b16]/10 dark:border-[#f9f3ea]/10 flex flex-col sm:flex-row items-center justify-between gap-3">
        <p className="text-xs font-label tracking-widest text-[#1d1b16] dark:text-[#f9f3ea] opacity-70 uppercase">
          © 2026 Tiny Puertecillo SpA
        </p>
        <p className="text-xs font-label tracking-widest text-[#1d1b16] dark:text-[#f9f3ea] opacity-70 uppercase">
          Architectural Retreats · Puertecillo, Chile
        </p>
                <a href="/admin" className="text-xs font-label tracking-widest text-[#1d1b16] dark:text-[#f9f3ea] opacity-60 hover:opacity-90 transition-opacity uppercase">Admin</a>
      </div>
    </footer>
      );
}
