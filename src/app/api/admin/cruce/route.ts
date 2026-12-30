import { NextRequest, NextResponse } from "next/server";
import { isValidSessionToken, ADMIN_COOKIE_NAME } from "@/lib/adminAuth";
import { ejecutarCruce } from "@/lib/ejecutarCruce";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Muestra lo que haría el cruce. Nunca escribe, aunque esté activo.
export async function GET(req: NextRequest) {
  if (!isValidSessionToken(req.cookies.get(ADMIN_COOKIE_NAME)?.value)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  try {
    return NextResponse.json(await ejecutarCruce({ soloVer: true }));
  } catch (err) {
    console.error(`[admin/cruce] ${err instanceof Error ? err.message : "error"}`);
    return NextResponse.json({ error: "No se pudo leer Airbnb y Booking. Intenta de nuevo." }, { status: 502 });
  }
}
