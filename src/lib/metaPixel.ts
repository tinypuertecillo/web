export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID ?? '';

type Fbq = (...args: unknown[]) => void;

// Envía un evento estándar al Pixel de Meta. Seguro de llamar aunque el Pixel no esté cargado.
export function trackPixel(evento: string, datos?: Record<string, unknown>) {
  if (!META_PIXEL_ID || typeof window === 'undefined') return;
  const fbq = (window as unknown as { fbq?: Fbq }).fbq;
  if (typeof fbq !== 'function') return;
  if (datos) fbq('track', evento, datos);
  else fbq('track', evento);
}
