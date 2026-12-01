"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { resolveGatePassTokenAction, scanGatePassAction } from "./actions";

type ResolvedPass = {
  status: string;
  student_full_name: string;
  nis: string;
  destination: string;
  due_back_at: string;
  allowed_action: "out" | "back" | null;
  is_overdue_now?: boolean;
};

type BarcodeResult = { rawValue: string };
type BarcodeDetectorLike = { detect: (video: HTMLVideoElement) => Promise<BarcodeResult[]> };
type BarcodeDetectorConstructor = new (options?: { formats: string[] }) => BarcodeDetectorLike;
type JsQrDecoder = (data: Uint8ClampedArray, width: number, height: number) => { data: string } | null;

export function GatePassScanner({ onMessage }: { onMessage: (message: string) => void }) {
  const router = useRouter();
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const frameRef = React.useRef<number | null>(null);
  const [token, setToken] = React.useState("");
  const [resolved, setResolved] = React.useState<ResolvedPass | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [cameraActive, setCameraActive] = React.useState(false);
  const [cameraMessage, setCameraMessage] = React.useState("");

  const stopCamera = React.useCallback(() => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setCameraActive(false);
  }, []);

  React.useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
  }, []);

  async function resolveValue(value: string) {
    if (!value.trim()) return;
    stopCamera();
    setBusy(true);
    try {
      const result = await resolveGatePassTokenAction(value.trim());
      if (!result.success) {
        onMessage("message" in result ? (result.message ?? "QR tidak dapat diproses.") : "QR tidak dapat diproses.");
        setResolved(null);
        return;
      }
      setToken(value.trim());
      setResolved(result.gatePass as ResolvedPass | null);
      if (!result.gatePass) onMessage("QR tidak ditemukan atau tidak dapat digunakan.");
    } catch {
      onMessage("QR gagal diproses karena koneksi bermasalah. Periksa jaringan lalu coba lagi.");
      setResolved(null);
    } finally {
      setBusy(false);
    }
  }

  async function resolve() { await resolveValue(token); }

  async function startCamera() {
    const detectorConstructor = (window as Window & { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector;
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraMessage("Akses kamera tidak tersedia. Gunakan input token manual.");
      return;
    }
    setCameraMessage("");
    try {
      let jsQr: JsQrDecoder | null = null;
      if (!detectorConstructor) {
        setCameraMessage("Menyiapkan pemindai QR…");
        jsQr = (await import("jsqr")).default;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      streamRef.current = stream;
      setCameraActive(true);
      const video = videoRef.current;
      if (!video) throw new Error("Elemen kamera belum siap.");
      video.srcObject = stream;
      await video.play();
      const detector = detectorConstructor ? new detectorConstructor({ formats: ["qr_code"] }) : null;
      const canvas = detector ? null : document.createElement("canvas");
      const context = canvas?.getContext("2d", { willReadFrequently: true }) ?? null;
      if (jsQr && !context) throw new Error("Canvas pemindai QR tidak tersedia.");
      let lastScanAt = 0;
      const detectFrame = async () => {
        const activeVideo = videoRef.current;
        if (!activeVideo || !streamRef.current) return;
        try {
          let value: string | undefined;
          if (detector) {
            const codes = await detector.detect(activeVideo);
            value = codes.find((code) => code.rawValue.trim())?.rawValue;
          } else if (jsQr && canvas && context && activeVideo.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && performance.now() - lastScanAt >= 140 && activeVideo.videoWidth && activeVideo.videoHeight) {
            lastScanAt = performance.now();
            canvas.width = activeVideo.videoWidth;
            canvas.height = activeVideo.videoHeight;
            context.drawImage(activeVideo, 0, 0, canvas.width, canvas.height);
            const image = context.getImageData(0, 0, canvas.width, canvas.height);
            value = jsQr(image.data, image.width, image.height)?.data;
          }
          if (value) {
            setToken(value);
            await resolveValue(value);
            return;
          }
        } catch {
          setCameraMessage("QR belum terbaca. Arahkan kamera ke kode atau gunakan input manual.");
        }
        if (streamRef.current) frameRef.current = requestAnimationFrame(() => { void detectFrame(); });
      };
      frameRef.current = requestAnimationFrame(() => { void detectFrame(); });
    } catch {
      stopCamera();
      setCameraMessage("Kamera atau pemindai QR gagal disiapkan. Periksa izin perangkat atau gunakan input token manual.");
    }
  }

  async function scan() {
    if (!resolved?.allowed_action) return;
    setBusy(true);
    try {
      const result = await scanGatePassAction(token, resolved.allowed_action);
      onMessage(result.success ? (result.gatePass?.status === "cancelled" ? "Izin telah kedaluwarsa sebelum santri keluar." : resolved.allowed_action === "out" ? "Keluar tercatat." : "Kembali tercatat.") : result.message || "Pemindaian gagal.");
      if (result.success) {
        setToken("");
        setResolved(null);
        router.refresh();
      }
    } catch {
      onMessage("Pemindaian gagal karena koneksi bermasalah. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="space-y-3 rounded-xl border p-4" aria-labelledby="gate-scanner-title">
    <h2 id="gate-scanner-title" className="font-semibold">Pemindai E-Tasrih</h2>
    <p className="text-sm text-muted-foreground">Scan QR memakai kamera, tinjau identitas dan status, lalu konfirmasi tindakan. Input manual tersedia sebagai fallback.</p>
    <div className={cameraActive ? "space-y-2" : "hidden"}><video ref={videoRef} muted playsInline aria-label="Pratinjau kamera E-Tasrih" aria-hidden={!cameraActive} className="max-h-64 w-full rounded-lg bg-black object-cover" />{cameraActive && <button type="button" onClick={stopCamera} className="min-h-11 rounded-lg border border-border px-3 py-2 text-sm">Tutup kamera</button>}</div>
    <div className="flex flex-wrap gap-2"><input aria-label="Token QR E-Tasrih" value={token} onChange={(event) => setToken(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void resolve(); } }} placeholder="Scan atau tempel token QR" className="min-w-0 flex-1 rounded border p-2" /><button type="button" onClick={() => void resolve()} disabled={busy || !token.trim()} className="rounded bg-secondary px-3 py-2">Cari token</button><button type="button" onClick={() => void startCamera()} disabled={busy || cameraActive} className="rounded border border-border px-3 py-2">Buka kamera</button></div>
    {cameraMessage && <p role="status" className="text-sm text-muted-foreground">{cameraMessage}</p>}
    {resolved && <div className="rounded-lg bg-surface-container-low p-3 text-sm" aria-live="polite"><p className="font-medium">{resolved.student_full_name} — {resolved.nis}</p><p>{resolved.destination}</p><p>Batas kembali: {new Date(resolved.due_back_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB</p>{resolved.is_overdue_now && <p className="font-medium text-error">Melewati batas kembali</p>}{resolved.allowed_action ? <button type="button" onClick={() => void scan()} disabled={busy} className="mt-2 rounded bg-primary px-3 py-2 text-primary-foreground">{resolved.allowed_action === "out" ? "Konfirmasi Keluar" : "Konfirmasi Kembali"}</button> : <p className="mt-2 text-muted-foreground">Tidak ada tindakan yang tersedia untuk status ini.</p>}</div>}
  </section>;
}
