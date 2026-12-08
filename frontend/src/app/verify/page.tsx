'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Camera } from 'lucide-react';
import QrCameraScannerModal from '@/components/qr/QrCameraScannerModal';
import { Button, Card, FormField, Input } from '@/components/ui';
import VerificationErrorCard from '@/components/verify/VerificationErrorCard';
import VerifiedIdentityCard, {
  type VerifiedStudentInfo,
} from '@/components/verify/VerifiedIdentityCard';
import { extractPassportToken } from '@/lib/passportQr';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

interface VerifyResult {
  is_valid: boolean;
  network_error?: boolean;
  student_info?: VerifiedStudentInfo;
  error?: string;
}

function VerifyContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTokenParam = searchParams.get('token') || '';
  const token = extractPassportToken(rawTokenParam);

  const [loading, setLoading] = useState(Boolean(token));
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

  const checkToken = useCallback(async () => {
    if (!token) {
      setLoading(false);
      setResult(null);
      return;
    }

    setLoading(true);
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timerId = controller ? window.setTimeout(() => controller.abort(), 8000) : null;
    try {
      const res = await fetch(`${API_BASE}/passport/verify/?token=${encodeURIComponent(token)}`, {
        signal: controller?.signal,
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json') || res.status >= 500) {
        throw new Error('Servidor indisponível');
      }
      const data = await res.json();
      setResult(data);
    } catch {
      setResult({
        is_valid: false,
        network_error: true,
        error:
          'Não foi possível contactar o servidor de verificação EduLink. Verifique a ligação à internet e tente novamente.',
      });
    } finally {
      if (timerId !== null) window.clearTimeout(timerId);
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    checkToken();
  }, [checkToken]);

  const applyScannedValue = (rawValue: string) => {
    const normalized = extractPassportToken(rawValue);
    if (!normalized) return;
    setManualInput('');
    router.replace(`/verify?token=${encodeURIComponent(normalized)}`);
  };

  return (
    <main className="min-h-screen bg-stone-50 flex items-center justify-center p-4">
      <Card padding="lg" className="w-full max-w-md rounded-3xl shadow-sm space-y-6">
        <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-4">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-teal-700 text-white font-bold flex items-center justify-center text-sm shadow-xs">
              E
            </div>
            <div>
              <h1 className="font-heading font-bold tracking-tight text-stone-900 text-sm leading-tight">
                EduLink Verificador
              </h1>
              <span className="text-[11px] text-stone-500">
                Validador de Identidade Académica
              </span>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11"
            onClick={() => setScannerOpen(true)}
            leftIcon={<Camera className="h-4 w-4" aria-hidden="true" />}
          >
            Câmara QR
          </Button>
        </div>

        {loading ? (
          <div className="py-12 text-center space-y-3" role="status" aria-live="polite">
            <div
              className="w-10 h-10 border-4 border-teal-700 border-t-transparent rounded-full animate-spin mx-auto"
              aria-hidden="true"
            />
            <p className="text-xs text-stone-500 font-medium">
              Validando assinatura criptográfica e matrícula...
            </p>
          </div>
        ) : result?.is_valid && result.student_info ? (
          <VerifiedIdentityCard studentInfo={result.student_info} />
        ) : token && result ? (
          <VerificationErrorCard
            networkError={result?.network_error}
            error={result?.error}
            onRetry={checkToken}
          />
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl border border-stone-200 bg-stone-50 p-4 text-center space-y-3">
              <p className="text-xs text-stone-600">
                Aponte a câmara ao QR Code do Cartão Académico Digital para validar a matrícula na
                hora ou cole a URL de verificação abaixo.
              </p>
              <Button
                type="button"
                fullWidth
                className="min-h-11"
                onClick={() => setScannerOpen(true)}
                leftIcon={<Camera className="h-4 w-4" aria-hidden="true" />}
              >
                Ler QR Code com Câmara
              </Button>
            </div>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            applyScannedValue(manualInput);
          }}
          className="pt-3 border-t border-stone-100 space-y-2.5"
        >
          <FormField id="verify-manual-token" label="Verificar outro cartão (URL ou Token JWT)">
            {({ id, describedBy }) => (
              <Input
                id={id}
                mono
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-describedby={describedBy}
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="https://.../verify?token=eyJ... ou eyJ..."
              />
            )}
          </FormField>
          <Button type="submit" variant="secondary" size="sm" fullWidth className="min-h-11">
            Validar Token
          </Button>
        </form>
      </Card>

      <QrCameraScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        title="Validar Cartão na Portaria / Balcão"
        description="Leia o QR Code do cartão digital para confirmar imediatamente a matrícula."
        onDetected={(_, extractedToken) => applyScannedValue(extractedToken)}
      />
    </main>
  );
}

export default function VerifyPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-stone-500">A carregar validador...</div>
      }
    >
      <VerifyContent />
    </Suspense>
  );
}
