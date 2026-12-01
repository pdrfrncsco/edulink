'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ImageUp, RefreshCw } from 'lucide-react';
import { AlertBanner, Button, Modal } from '@/components/ui';
import { extractPassportToken } from '@/lib/passportQr';

interface BarcodeDetectorLike {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue?: string }>>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

export interface QrCameraScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (rawText: string, extractedToken: string) => void;
  title?: string;
  description?: string;
}

/**
 * Accessible QR Code camera scanner modal using native `BarcodeDetector` when supported
 * and lazy-loaded `jsqr` canvas decoding as fallback (plus image upload capture).
 */
export default function QrCameraScannerModal({
  open,
  onClose,
  onDetected,
  title = 'Ler QR Code com Câmara',
  description = 'Aponte a câmara para o Cartão Académico Digital EduLink do estudante ou professor.',
}: QrCameraScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const detectedRef = useRef(false);

  const [starting, setStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState('A preparar câmara...');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');

  const stopCamera = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleSuccess = useCallback(
    (rawValue: string) => {
      const cleaned = rawValue.trim();
      if (!cleaned || detectedRef.current) return;
      detectedRef.current = true;
      stopCamera();
      const extracted = extractPassportToken(cleaned);
      onDetected(cleaned, extracted);
      onClose();
    },
    [onClose, onDetected, stopCamera]
  );

  const decodeCanvasWithJsQr = useCallback(async (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    const jsqrMod = await import('jsqr');
    const jsQR = jsqrMod.default;
    const imageData = ctx.getImageData(0, 0, width, height);
    const decoded = jsQR(imageData.data, width, height, { inversionAttempts: 'dontInvert' });
    return decoded?.data || null;
  }, []);

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }

    let cancelled = false;
    detectedRef.current = false;
    setCameraError(null);
    setStarting(true);
    setStatusMessage('A solicitar acesso à câmara...');

    const runScanner = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Este browser ou ligação (HTTP não seguro) não permite acesso direto à câmara. Carregue uma fotografia do QR ou cole o token.'
        );
        setStarting(false);
        return;
      }

      let detector: BarcodeDetectorLike | null = null;
      const DetectorCtor = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor })
        .BarcodeDetector;
      if (DetectorCtor) {
        try {
          const formats = DetectorCtor.getSupportedFormats
            ? await DetectorCtor.getSupportedFormats()
            : ['qr_code'];
          if (formats.includes('qr_code')) {
            detector = new DetectorCtor({ formats: ['qr_code'] });
          }
        } catch {
          detector = null;
        }
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setStarting(false);
        setStatusMessage(
          detector
            ? 'Câmara ativa (leitura nativa). Centre o QR Code na moldura.'
            : 'Câmara ativa. Centre o QR Code na moldura.'
        );

        const scanLoop = async () => {
          if (cancelled || detectedRef.current) return;
          const video = videoRef.current;
          if (video && video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
            try {
              if (detector) {
                const hits = await detector.detect(video);
                const raw = hits.find((h) => h.rawValue)?.rawValue;
                if (raw) {
                  handleSuccess(raw);
                  return;
                }
              } else {
                const canvas = canvasRef.current || document.createElement('canvas');
                canvasRef.current = canvas;
                const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
                const targetW = Math.max(1, Math.round(video.videoWidth * scale));
                const targetH = Math.max(1, Math.round(video.videoHeight * scale));
                canvas.width = targetW;
                canvas.height = targetH;
                const ctx = canvas.getContext('2d', { willReadFrequently: true });
                if (ctx) {
                  ctx.drawImage(video, 0, 0, targetW, targetH);
                  const raw = await decodeCanvasWithJsQr(ctx, targetW, targetH);
                  if (raw) {
                    handleSuccess(raw);
                    return;
                  }
                }
              }
            } catch {
              // Ignore transient frame decode errors and continue scanning
            }
          }
          if (!cancelled && !detectedRef.current) {
            timerRef.current = window.setTimeout(scanLoop, 180);
          }
        };

        timerRef.current = window.setTimeout(scanLoop, 200);
      } catch {
        if (!cancelled) {
          setStarting(false);
          setCameraError(
            'Não foi possível abrir a câmara. Verifique as permissões do browser, carregue uma foto do QR ou cole o código manualmente.'
          );
        }
      }
    };

    runScanner();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, facingMode, decodeCanvasWithJsQr, handleSuccess, stopCamera]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setCameraError(null);
    setStatusMessage('A analisar fotografia do QR Code...');

    try {
      const bitmap = await createImageBitmap(file);
      const canvas = canvasRef.current || document.createElement('canvas');
      canvasRef.current = canvas;
      const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Contexto canvas indisponível.');

      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close?.();

      const raw = await decodeCanvasWithJsQr(ctx, canvas.width, canvas.height);
      if (!raw) {
        setCameraError('Não foi possível detetar nenhum QR Code legível nesta imagem.');
        return;
      }
      handleSuccess(raw);
    } catch {
      setCameraError('Falha ao ler a fotografia selecionada. Tente outra imagem nítida do QR Code.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        stopCamera();
        onClose();
      }}
      title={title}
      description={description}
      size="md"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="min-h-11"
              onClick={() => setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))}
              leftIcon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
            >
              Trocar Câmara
            </Button>
            <Button
              type="button"
              variant="outline"
              size="md"
              className="min-h-11"
              onClick={() => fileInputRef.current?.click()}
              leftIcon={<ImageUp className="h-4 w-4" aria-hidden="true" />}
            >
              Foto do QR
            </Button>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="md"
            className="min-h-11"
            onClick={() => {
              stopCamera();
              onClose();
            }}
          >
            Cancelar
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          aria-label="Selecionar ou fotografar imagem do QR Code"
          onChange={handlePhotoUpload}
        />

        {cameraError && <AlertBanner tone="error">{cameraError}</AlertBanner>}

        <div className="relative aspect-square max-w-xs mx-auto rounded-2xl overflow-hidden bg-stone-950 border border-stone-800 flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="w-full h-full object-cover"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-teal-400/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]"
          />
          {starting && !cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-stone-950/80 text-white gap-2 p-4 text-center">
              <Camera className="h-6 w-6 text-teal-400 animate-pulse" aria-hidden="true" />
              <span className="text-xs">A iniciar câmara...</span>
            </div>
          )}
        </div>

        <p role="status" aria-live="polite" className="text-xs text-stone-600 text-center">
          {statusMessage}
        </p>
      </div>
    </Modal>
  );
}
