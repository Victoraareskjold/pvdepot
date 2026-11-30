"use client";

/**
 * Kontrakten mellom appen (i iframe) og nettsiden rundt.
 *
 * Appen sender:
 *   { source: "pvdepot", type: "resize", height }      ved hver høydeendring
 *   { source: "pvdepot", type: "submit-lead", requestId, payload }
 *        ber nettsiden lagre leadet via sin egen /api/leads/create
 *   { source: "pvdepot", type: "lead", eventId, value } når et lead er sendt
 *
 * Nettsiden svarer på submit-lead med
 *   { source: "pvwebsites", type: "lead-result", requestId, ok, error? }
 *
 * Nettsiden setter iframe-høyden og sender brukeren til /takk når et lead er
 * sendt. Der teller Consentify/GTM konverteringen etter samtykke. Appen
 * laster ingen pixler selv.
 */

export const EMBED_SOURCE = "pvdepot";

export interface TrackingParams {
  site: string;
  gclid: string;
  fbclid: string;
  /** Klikk-ID fra ChatGPT-annonser (OpenAI) */
  oppref: string;
  utmCampaign: string;
}

export function readTrackingParams(): TrackingParams {
  const p = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
  return {
    site: p.get("site") || "smartelektrosol",
    gclid: p.get("gclid") || "",
    fbclid: p.get("fbclid") || "",
    oppref: p.get("oppref") || "",
    utmCampaign: p.get("utm_campaign") || "",
  };
}

export const isEmbedded = () => typeof window !== "undefined" && window.parent !== window;

function post(message: Record<string, unknown>) {
  if (!isEmbedded()) return;
  window.parent.postMessage({ source: EMBED_SOURCE, ...message }, "*");
}

/** Sender dokumenthøyden til nettsiden hver gang den endres. Returnerer opprydding. */
export function startResizeReporting(): () => void {
  if (!isEmbedded()) return () => {};
  let last = 0;
  const send = () => {
    const height = Math.ceil(document.documentElement.scrollHeight);
    if (height !== last) {
      last = height;
      post({ type: "resize", height });
    }
  };
  const ro = new ResizeObserver(send);
  ro.observe(document.body);
  send();
  return () => ro.disconnect();
}

export function reportLead(eventId: string, value: number) {
  post({ type: "lead", eventId, value, currency: "NOK" });
}

const PARENT_TIMEOUT_MS = 15_000;

/**
 * Lar nettsiden rundt (pvwebsites) lagre leadet fra kundens nettleser, slik
 * sol-skjemaene gjør. Da slipper vi Vercel-brannmuren på smartelektrosol.no,
 * som stopper kall fra pvdepot-serveren. Gir "no-parent" når appen ikke ligger
 * i en nettside, eller nettsiden ikke svarer innen 15 sekunder (eldre versjon);
 * da bruker skjemaet reserveveien /api/lead.
 */
export function submitViaParent(payload: unknown): Promise<{ ok: true } | { ok: false; error: string } | "no-parent"> {
  if (!isEmbedded()) return Promise.resolve("no-parent");
  const requestId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
  return new Promise((resolve) => {
    const done = (v: { ok: true } | { ok: false; error: string } | "no-parent") => {
      window.removeEventListener("message", onMessage);
      clearTimeout(timer);
      resolve(v);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window.parent) return;
      const d = event.data;
      if (!d || d.source !== "pvwebsites" || d.type !== "lead-result" || d.requestId !== requestId) return;
      done(d.ok ? { ok: true } : { ok: false, error: String(d.error || "Henvendelsen ble ikke sendt. Prøv igjen.") });
    };
    const timer = setTimeout(() => done("no-parent"), PARENT_TIMEOUT_MS);
    window.addEventListener("message", onMessage);
    post({ type: "submit-lead", requestId, payload });
  });
}
