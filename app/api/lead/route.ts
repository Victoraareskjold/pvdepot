import { NextResponse } from "next/server";
import { toLeadsApiPayload, type LeadFormBody } from "@/lib/leadPayload";

/**
 * Reservevei for leads. Vanligvis sender nettsiden rundt (pvwebsites) leadet
 * selv fra kundens nettleser (se `submitViaParent` i lib/embed.ts). Denne
 * ruten brukes når appen åpnes uten nettsiden rundt, eller nettsiden ikke
 * svarer. Den videresender til LEADS_API_URL fra serveren; merk at
 * Vercel-brannmuren på smartelektrosol.no kan avvise slike kall (429).
 * Uten LEADS_API_URL logges leadet bare (tørrmodus for utvikling).
 */

export async function POST(req: Request) {
  let body: LeadFormBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Ugyldig forespørsel." }, { status: 400 });
  }

  const check = toLeadsApiPayload(body);
  // Roboter: svar som om alt gikk bra.
  if (check.ok === "bot") return NextResponse.json({ success: true });
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 });
  const payload = check.payload;

  const target = process.env.LEADS_API_URL;
  if (!target) {
    // I drift skal et lead aldri forsvinne i stillhet.
    if (process.env.VERCEL_ENV === "production") {
      console.error("[lead] LEADS_API_URL er ikke satt i produksjon. Leadet ble ikke lagret:", payload);
      return NextResponse.json(
        { error: "Vi fikk ikke lagret henvendelsen. Prøv igjen, eller ring oss." },
        { status: 503 },
      );
    }
    console.info("[lead] Tørrmodus, LEADS_API_URL er ikke satt:", payload);
    return NextResponse.json({ success: true, dryRun: true });
  }

  try {
    const res = await fetch(target, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      console.error("[lead] Videresending feilet", res.status, await res.text().catch(() => ""));
      return NextResponse.json(
        { error: "Vi fikk ikke lagret henvendelsen. Prøv igjen, eller ring oss." },
        { status: 502 },
      );
    }
  } catch (err) {
    console.error("[lead] Videresending feilet", err);
    return NextResponse.json(
      { error: "Vi fikk ikke lagret henvendelsen. Prøv igjen, eller ring oss." },
      { status: 502 },
    );
  }

  return NextResponse.json({ success: true });
}
