import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { cruceActivo, ejecutarCruce } from "@/lib/ejecutarCruce";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Repaso diario (cron de Vercel) por si se perdió algún aviso.
export async function GET(req: NextRequest) {
  const secreto = process.env.CRON_SECRET;
  const hash = (s: string) => crypto.createHash("sha256").update(s).digest();
  if (!secreto || !crypto.timingSafeEqual(hash(req.headers.get("authorization") ?? ""), hash(`Bearer ${secreto}`))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  if (!cruceActivo()) return NextResponse.json({ activo: false });
  try {
    const r = await ejecutarCruce();
    return NextResponse.json({ activo: true, errores: r.errores.length, revisar: r.plan.revisar.length }, { status: r.errores.length ? 500 : 200 });
  } catch (err) {
    console.error(`[cruce] ${err instanceof Error ? err.message : "error"}`);
    return NextResponse.json({ error: "No se pudo hacer el cruce" }, { status: 500 });
  }
}
