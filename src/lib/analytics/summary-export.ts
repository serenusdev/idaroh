export interface SummaryExportData {
  period: { from: string; to: string; label?: string };
  roster: number;
  checkedIn: number;
  reports: number;
  tasks: number;
}

function esc(value: string | number): string {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char] || char));
}

export function createSummarySvg(data: SummaryExportData): string {
  const rate = data.roster > 0 ? Math.min(100, Math.round((data.checkedIn / data.roster) * 100)) : 0;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 160"><title>Rekap ${esc(data.period.from)} sampai ${esc(data.period.to)}</title><rect width="420" height="160" fill="#fff"/><text x="20" y="28" font-family="sans-serif" font-size="16">Rekap ${esc(data.period.label || "operasional")}</text><text x="20" y="58" font-family="sans-serif" font-size="13">Presensi ${rate}% (${esc(data.checkedIn)}/${esc(data.roster)})</text><text x="20" y="84" font-family="sans-serif" font-size="13">Laporan ${esc(data.reports)}</text><text x="20" y="110" font-family="sans-serif" font-size="13">Tugas ${esc(data.tasks)}</text><text x="20" y="140" font-family="sans-serif" font-size="11">${esc(data.period.from)} — ${esc(data.period.to)} WIB</text></svg>`;
}

export function createSummaryDocument(data: SummaryExportData, format: "html" | "csv" = "html"): string {
  if (format === "csv") return ["metrik,nilai,periode_dari,periode_sampai,roster", `presensi,${Math.min(data.checkedIn, data.roster)},${data.period.from},${data.period.to},${data.roster}`, `laporan,${data.reports},${data.period.from},${data.period.to},${data.roster}`, `tugas,${data.tasks},${data.period.from},${data.period.to},${data.roster}`].join("\n");
  return `<!doctype html><html><head><meta charset="utf-8"><title>Rekap ${esc(data.period.from)}-${esc(data.period.to)}</title></head><body><h1>Rekap operasional</h1><p>Periode: ${esc(data.period.from)} s.d. ${esc(data.period.to)} WIB · Roster: ${esc(data.roster)}</p><ul><li>Presensi: ${esc(Math.min(data.checkedIn, data.roster))}</li><li>Laporan: ${esc(data.reports)}</li><li>Tugas: ${esc(data.tasks)}</li></ul></body></html>`;
}

