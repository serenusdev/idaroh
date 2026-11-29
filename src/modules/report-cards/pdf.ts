import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, rgb, type PDFPage, type PDFFont } from "pdf-lib";
import * as fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import type { ReportCardBatchItem } from "./types";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 42;
const TEXT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const LINE_HEIGHT = 15;
const DARK = rgb(0.08, 0.22, 0.17);
const MUTED = rgb(0.31, 0.39, 0.36);
const EMERALD = rgb(0.06, 0.39, 0.29);
const PEARL = rgb(0.96, 0.98, 0.97);
const BORDER = rgb(0.84, 0.89, 0.86);

function display(value: unknown, fallback = "—"): string {
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  return fallback;
}

function formatLines(item: ReportCardBatchItem) {
  const tahfidz = item.tahfidzData ?? {};
  const halaqah = Array.isArray(tahfidz.halaqah_logs) ? tahfidz.halaqah_logs : [];
  const diniyah = Array.isArray(item.diniyahScores) ? item.diniyahScores : [];
  const adabRecord = item.adabScores ?? {};
  const aspects = adabRecord.aspects && typeof adabRecord.aspects === "object" && !Array.isArray(adabRecord.aspects)
    ? adabRecord.aspects as Record<string, unknown>
    : Object.fromEntries(Object.entries(adabRecord).filter(([key]) => key !== "musyrif_note"));
  const attendance = item.attendanceSummary ?? {};

  const tahfidzLines = [
    `Target hafalan: ${display(tahfidz.target_juz, "0")} juz`,
    `Capaian hafalan: ${display(tahfidz.achieved_juz, "0")} juz`,
    `Predikat tajwid: ${display(tahfidz.tajwid_grade)}`,
    `Catatan: ${display(tahfidz.notes)}`,
    ...halaqah.slice(0, 10).map((value) => {
      const log = value && typeof value === "object" ? value as Record<string, unknown> : {};
      return `Setoran ${display(log.entry_type)}: ${display(log.surah_name)} ayat ${display(log.ayah_from)}–${display(log.ayah_to)} (${display(log.quality_grade)})`;
    }),
  ];
  const diniyahLines = diniyah.length
    ? diniyah.map((value) => {
      const score = value && typeof value === "object" ? value as Record<string, unknown> : {};
      return `${display(score.subject, "Mata pelajaran")}: ${display(score.score)}${score.grade ? ` (${display(score.grade)})` : ""}`;
    })
    : ["Nilai diniyah belum diisi."];
  const adabLines = [
    ...Object.entries(aspects).map(([aspect, value]) => `${aspect}: ${display(value)}`),
    `Catatan musyrif: ${display(adabRecord.musyrif_note)}`,
  ];
  const attendanceLines = [
    `Hadir: ${display(attendance.present, "0")} hari`,
    `Terlambat: ${display(attendance.late, "0")} kali`,
    `Izin/sakit: ${display(attendance.excused, "0")} kali`,
    `Pelanggaran: ${display(attendance.violations_count, "0")} catatan`,
    `Poin pelanggaran: ${display(attendance.violations_points, "0")} poin`,
    `Tugas selesai: ${display(attendance.tasks_completed, "0")}`,
    `Laporan terkirim: ${display(attendance.reports_submitted, "0")}`,
    `Sumber rekap: ${attendance.source === "auto_idaroh" ? "sinkronisasi aplikasi" : "input manual"}`,
  ];
  return [
    ["CAPAIAN TAHFIDZ", tahfidzLines],
    ["NILAI DINIYAH / KITAB", diniyahLines],
    ["ADAB & AKHLAK", adabLines],
    ["REKAP KEDISIPLINAN", attendanceLines],
  ] as const;
}

function wrapText(font: PDFFont, text: string, fontSize: number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && font.widthOfTextAtSize(candidate, fontSize) > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function renderReportCardPdf(item: ReportCardBatchItem, appUrl: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const fontPath = path.join(process.cwd(), "node_modules", "@fontsource", "noto-sans", "files", "noto-sans-latin-ext-400-normal.woff2");
  const font = await pdf.embedFont(await readFile(fontPath), { subset: true });
  pdf.setTitle(`Rapor ${item.fullName} - ${item.nis}`);
  pdf.setSubject("Rapor hasil belajar IDAROH");

  let page: PDFPage = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let cursorY: number;
  const drawHeader = (target: PDFPage) => {
    target.drawRectangle({ x: 0, y: PAGE_HEIGHT - 18, width: PAGE_WIDTH, height: 18, color: EMERALD });
    target.drawText("IDAROH  |  RAPOR HASIL BELAJAR", { x: MARGIN, y: PAGE_HEIGHT - 54, size: 15, font, color: DARK });
    target.drawText(item.termName ?? item.termCode ?? "Laporan semester", { x: MARGIN, y: PAGE_HEIGHT - 74, size: 9, font, color: MUTED });
  };
  drawHeader(page);
  cursorY = PAGE_HEIGHT - 95;
  const addPage = () => {
    page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    drawHeader(page);
    cursorY = PAGE_HEIGHT - 95;
  };

  page.drawRectangle({ x: MARGIN, y: cursorY - 62, width: TEXT_WIDTH, height: 58, color: PEARL, borderColor: BORDER, borderWidth: 0.8 });
  page.drawText(`Nama: ${item.fullName}`, { x: MARGIN + 12, y: cursorY - 23, size: 11, font, color: DARK });
  page.drawText(`NIS: ${item.nis}`, { x: MARGIN + 12, y: cursorY - 42, size: 10, font, color: MUTED });
  page.drawText(`Kamar: ${item.dormRoom ?? "—"}   Halaqah: ${item.halaqahGroup ?? "—"}`, { x: MARGIN + 220, y: cursorY - 42, size: 9, font, color: MUTED });
  cursorY -= 78;

  const drawBlock = (title: string, rawLines: string[]) => {
    const lines = rawLines.flatMap((line) => wrapText(font, line, 9, TEXT_WIDTH - 26));
    const linesPerPage = 30;
    for (let offset = 0; offset < Math.max(lines.length, 1); offset += linesPerPage) {
      const pageLines = lines.slice(offset, offset + linesPerPage);
      const blockHeight = 32 + Math.max(pageLines.length, 1) * LINE_HEIGHT;
      if (cursorY - blockHeight < 70) addPage();
      page.drawRectangle({ x: MARGIN, y: cursorY - blockHeight, width: TEXT_WIDTH, height: blockHeight, color: PEARL, borderColor: BORDER, borderWidth: 0.8 });
      page.drawText(offset === 0 ? title : `${title} (lanjutan)`, { x: MARGIN + 12, y: cursorY - 20, size: 10, font, color: EMERALD });
      let lineY = cursorY - 39;
      for (const line of pageLines) {
        page.drawText(line, { x: MARGIN + 12, y: lineY, size: 9, font, color: DARK });
        lineY -= LINE_HEIGHT;
      }
      cursorY -= blockHeight + 10;
    }
  };

  for (const [title, lines] of formatLines(item)) drawBlock(title, lines);

  if (cursorY < 150) addPage();
  const verifyUrl = `${appUrl.replace(/\/$/, "")}/verify/rapor/${encodeURIComponent(item.verificationHash)}`;
  const qrBytes = await QRCode.toBuffer(verifyUrl, { type: "png", margin: 1, width: 128, errorCorrectionLevel: "M" });
  const qrImage = await pdf.embedPng(qrBytes);
  page.drawRectangle({ x: MARGIN, y: 42, width: TEXT_WIDTH, height: 112, color: PEARL, borderColor: BORDER, borderWidth: 0.8 });
  page.drawText("VERIFIKASI DIGITAL", { x: MARGIN + 12, y: 132, size: 10, font, color: EMERALD });
  page.drawText("Pindai QR untuk memeriksa status publikasi rapor.", { x: MARGIN + 12, y: 112, size: 9, font, color: DARK });
  page.drawText(`Kode: ${item.verificationHash}`, { x: MARGIN + 12, y: 94, size: 8, font, color: MUTED });
  page.drawImage(qrImage, { x: PAGE_WIDTH - MARGIN - 92, y: 52, width: 92, height: 92 });

  return pdf.save();
}
