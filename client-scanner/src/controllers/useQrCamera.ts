// client-scanner/src/controllers/useQrCamera.ts
//
// Hook quản lý camera quét QR:
// - Fast path: BarcodeDetector native (Chrome/Edge Android, Desktop).
// - Fallback path: Dynamic import @zxing/browser (Firefox, Safari cũ, browser không có BarcodeDetector).
// - Yêu cầu secure context (HTTPS/localhost).

import { useCallback, useEffect, useRef, useState } from "react";

type CameraStatus = "starting" | "active" | "unsupported" | "denied" | "error";

interface DetectedBarcode {
  rawValue: string;
}

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<DetectedBarcode[]>;
}

interface BarcodeDetectorConstructor {
  new (options: { formats: string[] }): BarcodeDetectorLike;
}

type WindowWithBarcodeDetector = Window & {
  BarcodeDetector?: BarcodeDetectorConstructor;
};

export function useQrCamera(onDetected: (value: string) => void, enabled: boolean) {
  const [status, setStatus] = useState<CameraStatus>("starting");
  const [message, setMessage] = useState("Đang khởi động camera…");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frameRef = useRef<number | null>(null);
  const enabledRef = useRef(enabled);
  const callbackRef = useRef(onDetected);
  const lastScanRef = useRef({ value: "", at: 0 });
  const generationRef = useRef(0);
  const zxingReaderRef = useRef<any>(null);

  useEffect(() => {
    enabledRef.current = enabled;
    callbackRef.current = onDetected;
  }, [enabled, onDetected]);

  const stop = useCallback(() => {
    generationRef.current += 1;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setStream(null);
  }, []);

  const start = useCallback(async () => {
    stop();
    const generation = generationRef.current;
    setStatus("starting");
    setMessage("Đang khởi động camera…");

    // Kiểm tra secure context
    const isLocalhost =
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1" ||
      window.location.hostname === "[::1]";

    if (!window.isSecureContext && !isLocalhost) {
      setStatus("unsupported");
      setMessage("Camera chỉ hoạt động trong môi trường an toàn (HTTPS hoặc localhost).");
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("unsupported");
      setMessage("Trình duyệt không hỗ trợ truy cập camera.");
      return;
    }

    const NativeDetector = (window as WindowWithBarcodeDetector).BarcodeDetector;
    let useZxingFallback = false;

    if (!NativeDetector) {
      useZxingFallback = true;
      setMessage("Đang tải bộ giải mã QR tương thích…");
    }

    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      });

      if (generation !== generationRef.current) {
        nextStream.getTracks().forEach((track) => track.stop());
        return;
      }

      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.srcObject = nextStream;
      await video.play();

      if (generation !== generationRef.current) {
        nextStream.getTracks().forEach((track) => track.stop());
        return;
      }

      let nativeDetectorInstance: BarcodeDetectorLike | null = null;
      let canvas: HTMLCanvasElement | null = null;
      let ctx: CanvasRenderingContext2D | null = null;

      if (!useZxingFallback && NativeDetector) {
        nativeDetectorInstance = new NativeDetector({ formats: ["qr_code"] });
      } else {
        // Dynamic import @zxing/browser để tránh phình initial bundle
        try {
          const { BrowserQRCodeReader } = await import("@zxing/browser");
          zxingReaderRef.current = new BrowserQRCodeReader();
          canvas = document.createElement("canvas");
          ctx = canvas.getContext("2d", { willReadFrequently: true });
        } catch (zxingErr) {
          console.error("[useQrCamera] Lỗi nạp ZXing fallback:", zxingErr);
          setStatus("unsupported");
          setMessage("Không thể nạp bộ giải mã QR fallback.");
          return;
        }
      }

      streamRef.current = nextStream;
      setStream(nextStream);
      setStatus("active");
      setMessage(useZxingFallback ? "Camera hoạt động (ZXing Fallback)" : "Camera hoạt động (Native Fast-path)");

      let detecting = false;
      let lastDetectionAttempt = 0;

      const scanFrame = async (timestamp: number) => {
        if (generation !== generationRef.current) return;

        if (
          enabledRef.current &&
          !detecting &&
          video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
          timestamp - lastDetectionAttempt >= (useZxingFallback ? 250 : 180)
        ) {
          detecting = true;
          lastDetectionAttempt = timestamp;

          try {
            let value: string | undefined;

            if (nativeDetectorInstance) {
              const [barcode] = await nativeDetectorInstance.detect(video);
              value = barcode?.rawValue?.trim();
            } else if (zxingReaderRef.current && canvas && ctx && video.videoWidth > 0) {
              canvas.width = video.videoWidth;
              canvas.height = video.videoHeight;
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              try {
                const zxResult = await zxingReaderRef.current.decodeFromCanvas(canvas);
                value = zxResult?.getText()?.trim();
              } catch {
                // Không tìm thấy barcode trong frame này
              }
            }

            const now = Date.now();
            if (value && (value !== lastScanRef.current.value || now - lastScanRef.current.at > 3500)) {
              lastScanRef.current = { value, at: now };
              callbackRef.current(value);
            }
          } catch {
            // Bỏ frame nếu camera đang thay đổi focus/exposure
          } finally {
            detecting = false;
          }
        }

        if (generation === generationRef.current) {
          frameRef.current = requestAnimationFrame(scanFrame);
        }
      };

      frameRef.current = requestAnimationFrame(scanFrame);
    } catch (error) {
      if (generation !== generationRef.current) return;
      stop();
      const denied = error instanceof DOMException && error.name === "NotAllowedError";
      setStatus(denied ? "denied" : "error");
      setMessage(
        denied
          ? "Camera đang bị từ chối. Hãy cấp quyền camera trong cài đặt trình duyệt rồi thử lại."
          : "Không mở được camera. Hãy kiểm tra xem camera có đang bị ứng dụng khác chiếm dụng không."
      );
    }
  }, [stop]);

  useEffect(() => {
    start();
    return stop;
  }, [start, stop]);

  return { status, message, stream, start };
}
