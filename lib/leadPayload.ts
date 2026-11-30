/**
 * Gjør skjemaet om til det pvwebsites sitt /api/leads/create forventer.
 * Brukes både når nettsiden rundt sender leadet (vanlig vei, se
 * `submitViaParent` i lib/embed.ts) og av reserveveien /api/lead.
 */

export interface LeadFormBody {
  site?: string;
  company?: string;
  name?: string;
  phone?: string;
  email?: string;
  address?: string;
  comment?: string;
  summary?: string;
  gclid?: string;
  fbclid?: string;
  oppref?: string;
  utmCampaign?: string;
  /** Honningkrukke: skal være tom */
  website?: string;
}

export interface LeadsApiPayload {
  site: string;
  user_address: string;
  user_name: string;
  /** Lagres i eget felt (company) i dashbordet */
  user_company: string;
  user_phone: string;
  user_email: string;
  user_equipment: string;
  user_comment: string;
  gclid: string;
  fbclid: string;
  oppref: string;
  utmCampaign: string;
  lead_type: "lading";
}

const str = (v: unknown, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export type LeadCheck = { ok: true; payload: LeadsApiPayload } | { ok: false; error: string } | { ok: "bot" };

export function toLeadsApiPayload(body: LeadFormBody): LeadCheck {
  // Roboter fyller ut skjulte felt.
  if (str(body.website)) return { ok: "bot" };

  const company = str(body.company, 200);
  const name = str(body.name, 200);
  const phone = str(body.phone, 40);
  const email = str(body.email, 200);
  const address = str(body.address, 300);

  if (!company || !name || !phone || !email || !address) return { ok: false, error: "Fyll ut alle feltene." };
  if (!/^\S+@\S+\.\S+$/.test(email)) return { ok: false, error: "E-postadressen ser ikke riktig ut." };

  return {
    ok: true,
    payload: {
      site: str(body.site, 60).toLowerCase() || "smartelektrosol",
      user_address: address,
      user_name: name,
      user_company: company,
      user_phone: phone,
      user_email: email,
      user_equipment: "Bedriftslading for tunge kjøretøy",
      user_comment: [str(body.comment, 2000), str(body.summary, 4000)].filter(Boolean).join("\n\n"),
      gclid: str(body.gclid, 200),
      fbclid: str(body.fbclid, 300),
      oppref: str(body.oppref, 600),
      utmCampaign: str(body.utmCampaign, 200),
      // Egen type og egen pipelinekolonne for lading i dashbordet
      lead_type: "lading",
    },
  };
}
