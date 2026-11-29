import "server-only";

export type HealthTriage = {
  summary: string;
  urgency: "routine" | "urgent" | "emergency";
  first_aid: string[];
  otc_guidance: string[];
  red_flags: string[];
  disclaimer: string;
};

export type FeedbackModeration = {
  summary: string;
  category: "actionable" | "needs_review" | "urgent_safety";
  suggested_team: "pengurus" | "koordinator" | "not_applicable";
  redacted_terms: string[];
};

type GeminiResult<T> = { ok: true; data: T } | { ok: false; code: "AI_UNAVAILABLE" | "AI_TIMEOUT" | "AI_PROVIDER_ERROR" | "AI_INVALID_RESPONSE" };
type GeminiResponse = { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
type JsonSchema = Record<string, unknown>;
type Fetcher = typeof fetch;

const API_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent";
const HEALTH_DISCLAIMER = "Informasi ini bukan diagnosis atau pengganti tenaga kesehatan. Untuk kondisi darurat, segera hubungi tenaga kesehatan/IGD.";

function safeText(value: unknown, limit: number, fallback = "") {
  if (typeof value !== "string") return fallback;
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " ").trim().slice(0, limit);
}

function safeList(value: unknown, limit: number, itemLimit: number): string[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, limit).map((item) => safeText(item, itemLimit)).filter(Boolean);
}

function parseJson(text: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(text.trim());
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

async function requestJson<T>(params: { prompt: string; schema: JsonSchema; fetcher?: Fetcher }): Promise<GeminiResult<T>> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return { ok: false, code: "AI_UNAVAILABLE" };
  const fetcher = params.fetcher ?? fetch;
  try {
    const response = await fetcher(API_URL, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: params.prompt }] }],
        generationConfig: { responseMimeType: "application/json", responseSchema: params.schema, temperature: 0.2 },
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (response.status === 429) return { ok: false, code: "AI_PROVIDER_ERROR" };
    if (!response.ok) return { ok: false, code: "AI_PROVIDER_ERROR" };
    const body = await response.json() as GeminiResponse;
    const text = body.candidates?.[0]?.content?.parts?.find((part) => typeof part.text === "string")?.text;
    const data = text ? parseJson(text) : null;
    return data ? { ok: true, data: data as T } : { ok: false, code: "AI_INVALID_RESPONSE" };
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) return { ok: false, code: "AI_TIMEOUT" };
    return { ok: false, code: "AI_PROVIDER_ERROR" };
  }
}

export async function suggestHealthTriage(symptoms: string, temperatureC: number | null, fetcher?: Fetcher): Promise<GeminiResult<HealthTriage>> {
  const normalizedSymptoms = safeText(symptoms, 2000);
  const temperature = typeof temperatureC === "number" && Number.isFinite(temperatureC) ? temperatureC : null;
  if (normalizedSymptoms.length < 5) return { ok: false, code: "AI_INVALID_RESPONSE" };
  const schema = {
    type: "OBJECT",
    properties: {
      summary: { type: "STRING" },
      urgency: { type: "STRING", enum: ["routine", "urgent", "emergency"] },
      first_aid: { type: "ARRAY", items: { type: "STRING" } },
      otc_guidance: { type: "ARRAY", items: { type: "STRING" } },
      red_flags: { type: "ARRAY", items: { type: "STRING" } },
    },
    required: ["summary", "urgency", "first_aid", "otc_guidance", "red_flags"],
  };
  const prompt = [
    "Triage awal pesan kesehatan santri pondok. Jangan diagnosis, jangan menyarankan nama obat atau dosis, dan jangan menggantikan tenaga kesehatan.",
    "Kembalikan JSON sesuai schema: ringkasan singkat, urgensi, pertolongan pertama berisiko rendah, arahan OTC generik untuk berkonsultasi ke apoteker/wali, dan red flags.",
    "Jika ada tanda bahaya atau ragu, pilih urgent/emergency dan sarankan evaluasi tenaga kesehatan segera.",
    `Keluhan: ${normalizedSymptoms}`,
    `Suhu Celsius: ${temperature ?? "tidak diukur"}`,
  ].join("\n");
  const result = await requestJson<Omit<HealthTriage, "disclaimer">>({ prompt, schema, fetcher });
  if (!result.ok) return result;

  const parsedUrgency = result.data.urgency === "emergency" || result.data.urgency === "urgent" ? result.data.urgency : "routine";
  const keywordRedFlag = /sesak|sulit bernapas|tidak sadar|kejang|nyeri dada|pingsan|perdarahan berat|pendarahan berat/i.test(normalizedSymptoms);
  const feverRedFlag = temperature !== null && temperature >= 39.5;
  const redFlags = safeList(result.data.red_flags, 6, 160);
  if (keywordRedFlag && !redFlags.length) redFlags.push("Keluhan mengandung tanda bahaya; segera minta penilaian tenaga kesehatan.");
  if (feverRedFlag) redFlags.push("Suhu tinggi; segera konsultasikan ke tenaga kesehatan.");
  const firstAid = safeList(result.data.first_aid, 5, 180).filter((item) => !/\b\d+\s*(mg|ml|tablet|kapsul)|obat|medikasi|antibiotik|resep dokter/i.test(item));
  const otcGuidance = safeList(result.data.otc_guidance, 3, 180);
  return {
    ok: true,
    data: {
      summary: safeText(result.data.summary, 500, "Ringkasan triage tidak tersedia."),
      urgency: keywordRedFlag || feverRedFlag ? "emergency" : redFlags.length && parsedUrgency === "routine" ? "urgent" : parsedUrgency,
      first_aid: firstAid.length ? firstAid : ["Pantau kondisi dan minta bantuan orang dewasa; konsultasikan ke tenaga kesehatan bila gejala berlanjut."],
      otc_guidance: otcGuidance.length ? otcGuidance.map(() => "Konsultasikan pilihan OTC dengan wali dan tenaga kesehatan; jangan memberikan obat tanpa arahan yang sesuai.") : ["Konsultasikan obat OTC dengan wali dan tenaga kesehatan."],
      red_flags: redFlags,
      disclaimer: HEALTH_DISCLAIMER,
    },
  };
}

export async function summarizeAnonymousFeedback(messages: string[], fetcher?: Fetcher): Promise<GeminiResult<FeedbackModeration>> {
  const safeMessages = messages.slice(0, 30).map((message) => safeText(message, 500)).filter(Boolean);
  if (!safeMessages.length) return { ok: false, code: "AI_INVALID_RESPONSE" };
  const schema = {
    type: "OBJECT",
    properties: {
      summary: { type: "STRING" },
      category: { type: "STRING", enum: ["actionable", "needs_review", "urgent_safety"] },
      suggested_team: { type: "STRING", enum: ["pengurus", "koordinator", "not_applicable"] },
      redacted_terms: { type: "ARRAY", items: { type: "STRING" } },
    },
    required: ["summary", "category", "suggested_team", "redacted_terms"],
  };
  const prompt = [
    "Moderasi dan ringkas aspirasi anonim pondok. Jangan menebak identitas, jangan mengutip detail pribadi, dan tandai konten yang meminta keselamatan segera untuk tinjauan manusia.",
    "Kembalikan JSON ringkas berisi summary, category, suggested_team, dan redacted_terms. Jangan membuat keputusan otomatis terhadap pengirim.",
    ...safeMessages.map((message, index) => `Pesan ${index + 1}: ${message}`),
  ].join("\n");
  const result = await requestJson<FeedbackModeration>({ prompt, schema, fetcher });
  if (!result.ok) return result;
  const category = ["actionable", "needs_review", "urgent_safety"].includes(result.data.category) ? result.data.category : "needs_review";
  const suggestedTeam = ["pengurus", "koordinator", "not_applicable"].includes(result.data.suggested_team) ? result.data.suggested_team : "not_applicable";
  return {
    ok: true,
    data: {
      summary: safeText(result.data.summary, 1000, "Ringkasan tidak tersedia."),
      category,
      suggested_team: suggestedTeam,
      redacted_terms: safeList(result.data.redacted_terms, 20, 100),
    },
  };
}