import { after, NextRequest, NextResponse } from "next/server";
import { cruzarSiActivo } from "@/lib/ejecutarCruce";
import { firmaValida } from "@/lib/firmaRepull";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Aviso de Repull cuando entra, cambia o se cancela una reserva en Airbnb o Booking.
// Del aviso no se usa ningún dato: solo dispara una lectura completa y fresca.
export async function POST(req: NextRequest) {
  const cuerpo = await req.text();
  if (!firmaValida(cuerpo, req.headers.get("x-repull-signature"), process.env.REPULL_WEBHOOK_SECRET ?? "")) {
    return NextResponse.json({ error: "Firma no válida" }, { status: 401 });
  }
  // Repull espera respuesta en menos de 10 segundos: se responde y el cruce sigue después
  after(cruzarSiActivo);
  return NextResponse.json({ ok: true });
}
