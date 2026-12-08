'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Flashlight, ImageUp, RefreshCw } from 'lucide-react';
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
  const jsqrRef = useRef<(typeof import('jsqr'))['default'] | null>(null);
  const frameTickRef = useRef(0);

  const [starting, setStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState('A preparar câmara...');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);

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
    setTorchSupported(false);
    setTorchOn(false);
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

  const decodeCanvasWithJsQr = useCallback(
    async (
      ctx: CanvasRenderingContext2D,
      width: number,
      height: number,
      inversionAttempts: 'dontInvert' | 'attemptBoth' = 'dontInvert'
    ) => {
      if (!jsqrRef.current) {
        const jsqrMod = await import('jsqr');
        jsqrRef.current = jsqrMod.default;
      }
      const imageData = ctx.getImageData(0, 0, width, height);
      const decoded = jsqrRef.current(imageData.data, width, height, { inversionAttempts });
      return decoded?.data || null;
    },
    []
  );

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()?.[0];
    if (!track) return;
    const nextState = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: nextState } as MediaTrackConstraintSet],
      });
      setTorchOn(nextState);
    } catch {
      setTorchSupported(false);
      setTorchOn(false);
    }
  };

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
        const primaryTrack = stream.getVideoTracks()[0];
        const caps = primaryTrack?.getCapabilities?.() as { torch?: boolean } | undefined;
        setTorchSupported(Boolean(caps?.torch));
        setTorchOn(false);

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
                const scale = Math.min(1, 560 / Math.max(video.videoWidth, video.videoHeight));
                const targetW = Math.max(1, Math.round(video.videoWidth * scale));
                const targetH = Math.max(1, Math.round(video.videoHeight * scale));
                canvas.width = targetW;
                canvas.height = targetH;
                const ctx = canvas.getContext('2d', { willReadFrequently: true });
                if (ctx) {
                  ctx.drawImage(video, 0, 0, targetW, targetH);
                  frameTickRef.current += 1;
                  const mode = frameTickRef.current % 3 === 0 ? 'attemptBoth' : 'dontInvert';
                  const raw = await decodeCanvasWithJsQr(ctx, targetW, targetH, mode);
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
      } catch (err) {
        if (!cancelled) {
          setStarting(false);
          const errName = err instanceof Error ? err.name : '';
          if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
            setCameraError(
              'Permissão de câmara recusada. Autorize a câmara nas definições do browser ou carregue uma imagem do QR.'
            );
          } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
            setCameraError(
              'Nenhuma câmara disponível neste dispositivo. Utilize "Foto / Galeria" ou cole o token manualmente.'
            );
          } else {
            setCameraError(
              'Não foi possível abrir a câmara. Verifique as permissões do browser, carregue uma foto do QR ou cole o código manualmente.'
            );
          }
        }
      }
    };

    runScanner();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, facingMode, decodeCanvasWithJsQr, handleSuccess, stopCamera]);

  const loadDrawableImage = async (file: File): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void }> => {
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(file);
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          cleanup: () => bitmap.close?.(),
        };
      } catch {
        // Fallback below for Android WebViews/browsers that fail on EXIF/createImageBitmap
      }
    }

    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Falha ao descodificar imagem.'));
        el.src = objectUrl;
      });
      return {
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      };
    } catch (err) {
      URL.revokeObjectURL(objectUrl);
      throw err;
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setCameraError(null);
    setStatusMessage('A analisar fotografia do QR Code...');

    try {
      const loaded = await loadDrawableImage(file);
      try {
        const canvas = canvasRef.current || document.createElement('canvas');
        canvasRef.current = canvas;
        const scale = Math.min(1, 1024 / Math.max(loaded.width, loaded.height));
        canvas.width = Math.max(1, Math.round(loaded.width * scale));
        canvas.height = Math.max(1, Math.round(loaded.height * scale));
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error('Contexto canvas indisponível.');

        ctx.drawImage(loaded.source, 0, 0, canvas.width, canvas.height);
        const raw = await decodeCanvasWithJsQr(ctx, canvas.width, canvas.height, 'attemptBoth');
        if (!raw) {
          setCameraError('Não foi possível detetar nenhum QR Code legível nesta imagem.');
          return;
        }
        handleSuccess(raw);
      } finally {
        loaded.cleanup();
      }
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
            {torchSupported && (
              <Button
                type="button"
                variant={torchOn ? 'primary' : 'outline'}
                size="md"
                className="min-h-11"
                onClick={toggleTorch}
                leftIcon={<Flashlight className="h-4 w-4" aria-hidden="true" />}
              >
                {torchOn ? 'Lanterna ON' : 'Lanterna'}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="md"
              className="min-h-11"
              onClick={() => fileInputRef.current?.click()}
              leftIcon={<ImageUp className="h-4 w-4" aria-hidden="true" />}
            >
              Foto / Galeria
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
