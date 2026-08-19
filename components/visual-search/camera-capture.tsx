"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, LoaderCircle, ScanLine } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { frameToFile } from "@/lib/barcode/camera";
import { hasNativeBarcodeDetector, normalizeBarcode } from "@/lib/barcode/detector";

type NativeDetector = { detect(source: ImageBitmapSource): Promise<{ rawValue: string }[]> };
type NativeDetectorConstructor = new () => NativeDetector;

export function CameraCapture({ disabled, onBarcode, onCapture }: { disabled?: boolean; onBarcode: (barcode: string, frame: File) => void; onCapture: (frame: File) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | undefined>(undefined);
  const controlsRef = useRef<{ stop(): void } | undefined>(undefined);
  const [status, setStatus] = useState<"idle" | "starting" | "active" | "error">("idle");
  const [message, setMessage] = useState<string>();
  const detectedRef = useRef(false);

  function stopCamera() {
    controlsRef.current?.stop();
    controlsRef.current = undefined;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = undefined;
    if (videoRef.current) videoRef.current.srcObject = null;
    setStatus("idle");
  }

  useEffect(() => () => {
    controlsRef.current?.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  async function emitBarcode(value: string) {
    if (detectedRef.current || !videoRef.current) return;
    detectedRef.current = true;
    try {
      const frame = await frameToFile(videoRef.current);
      stopCamera();
      onBarcode(normalizeBarcode(value), frame);
    } catch (error) {
      detectedRef.current = false;
      setMessage(error instanceof Error ? error.message : "อ่าน Barcode ไม่สำเร็จ");
    }
  }

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("error");
      setMessage("Browser นี้ไม่รองรับกล้อง กรุณาเลือกรูปจากเครื่องแทน");
      return;
    }
    setStatus("starting");
    setMessage(undefined);
    detectedRef.current = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" } } });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) throw new Error("ไม่พบพื้นที่แสดงภาพจากกล้อง");
      video.srcObject = stream;
      await video.play();
      setStatus("active");

      if (hasNativeBarcodeDetector()) {
        const Detector = (globalThis as typeof globalThis & { BarcodeDetector: NativeDetectorConstructor }).BarcodeDetector;
        const detector = new Detector();
        const scan = async () => {
          if (!streamRef.current || detectedRef.current) return;
          try {
            const [result] = await detector.detect(video);
            if (result?.rawValue) { await emitBarcode(result.rawValue); return; }
          } catch { /* transient frames are expected while autofocus settles */ }
          window.setTimeout(() => { void scan(); }, 300);
        };
        void scan();
      } else {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const reader = new BrowserMultiFormatReader();
        controlsRef.current = await reader.decodeFromStream(stream, video, (result) => {
          if (result) void emitBarcode(result.getText());
        });
      }
    } catch {
      stopCamera();
      setStatus("error");
      setMessage("เปิดกล้องไม่ได้ กรุณาอนุญาตสิทธิ์กล้อง หรือเลือกรูปจากเครื่องแทน");
    }
  }

  async function capture() {
    if (!videoRef.current) return;
    try {
      const frame = await frameToFile(videoRef.current);
      stopCamera();
      onCapture(frame);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "จับภาพไม่สำเร็จ");
    }
  }

  return <div className="space-y-3">
    <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-black">
      <video ref={videoRef} muted playsInline aria-label="ภาพจากกล้อง" className="h-full w-full object-cover" />
      {status !== "active" ? <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/80"><Camera className="size-10" /><span className="text-sm">สแกน Barcode หรือถ่ายรูปสินค้า</span></div> : <div className="pointer-events-none absolute inset-8 rounded-lg border-2 border-white/70"><ScanLine className="absolute left-1/2 top-1/2 size-10 -translate-x-1/2 -translate-y-1/2 text-white/80" /></div>}
    </div>
    <div className="grid grid-cols-2 gap-2">
      {status === "active" ? <><Button className="h-11" onClick={() => { void capture(); }} disabled={disabled}><Camera /> ถ่ายรูป</Button><Button className="h-11" variant="outline" onClick={stopCamera}><CameraOff /> ปิดกล้อง</Button></> : <Button className="col-span-2 h-11" onClick={() => { void startCamera(); }} disabled={disabled || status === "starting"}>{status === "starting" ? <LoaderCircle className="animate-spin" /> : <Camera />} เปิดกล้องหลัง</Button>}
    </div>
    {message ? <Alert variant="destructive"><AlertDescription>{message}</AlertDescription></Alert> : null}
  </div>;
}
