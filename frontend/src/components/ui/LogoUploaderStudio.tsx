'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, ImagePlus, Trash2, UploadCloud } from 'lucide-react';
import { buttonClassName } from './buttonStyles';
import { cn } from './cn';
import { ServiceBrandMark } from './ServiceBrandMark';

export interface LogoUploaderStudioProps {
  title?: string;
  description?: string;
  currentLogoUrl?: string | null;
  selectedFile?: File | null;
  fallbackMonogram: string;
  fallbackColor?: string;
  brandName?: string;
  serviceKey?: string | null;
  allowSvg?: boolean;
  maxSizeMb?: number;
  busy?: boolean;
  compact?: boolean;
  onUpload?: (file: File) => Promise<void> | void;
  onFileSelect?: (file: File | null) => void;
  onRemove?: () => Promise<void> | void;
  onValidationError?: (message: string) => void;
}

const RASTER_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const RASTER_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp']);

/**
 * Reusable logo uploader with client-side format/size checks and a 3-context live preview studio
 * (light surface #FFFFFF, dark surface #1C1917, and compact 32x32px avatar).
 */
export function LogoUploaderStudio({
  title = 'Logótipo e Pré-visualização',
  description,
  currentLogoUrl,
  selectedFile,
  fallbackMonogram,
  fallbackColor = '#0F766E',
  brandName = 'Instituição',
  serviceKey,
  allowSvg = false,
  maxSizeMb = 2,
  busy = false,
  compact = false,
  onUpload,
  onFileSelect,
  onRemove,
  onValidationError,
}: LogoUploaderStudioProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [stagedObjectUrl, setStagedObjectUrl] = useState<string | null>(null);
  const [stagedFileName, setStagedFileName] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedFile) {
      setStagedObjectUrl(null);
      setStagedFileName(null);
      return;
    }
    const nextUrl = URL.createObjectURL(selectedFile);
    setStagedObjectUrl(nextUrl);
    setStagedFileName(selectedFile.name);
    return () => {
      URL.revokeObjectURL(nextUrl);
    };
  }, [selectedFile]);

  const effectivePreviewUrl = stagedObjectUrl || currentLogoUrl || null;
  const acceptedMimeList = allowSvg
    ? 'image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg'
    : 'image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp';
  const formatHint = allowSvg ? 'PNG, SVG, WebP ou JPEG' : 'PNG, WebP ou JPEG';

  async function processSelectedFile(file: File | undefined | null) {
    if (!file || busy) return;
    setLocalError(null);

    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const isRaster = RASTER_MIMES.has(file.type) || RASTER_EXTS.has(ext);
    const isSvg = allowSvg && (file.type === 'image/svg+xml' || ext === 'svg');

    if (!isRaster && !isSvg) {
      const msg = `Formato não suportado. Envie uma imagem em ${formatHint}.`;
      setLocalError(msg);
      onValidationError?.(msg);
      return;
    }

    if (file.size <= 0) {
      const msg = 'O ficheiro selecionado está vazio.';
      setLocalError(msg);
      onValidationError?.(msg);
      return;
    }

    if (file.size > maxSizeMb * 1024 * 1024) {
      const msg = `O ficheiro excede o limite de ${maxSizeMb} MB.`;
      setLocalError(msg);
      onValidationError?.(msg);
      return;
    }

    if (isSvg) {
      try {
        const snippet = await file.slice(0, 8192).text();
        if (!snippet.includes('<svg') || /<script|on\w+\s*=|javascript:/i.test(snippet)) {
          const msg = 'Ficheiro SVG rejeitado por segurança. Remova scripts ou atributos executáveis.';
          setLocalError(msg);
          onValidationError?.(msg);
          return;
        }
      } catch {
        const msg = 'Não foi possível validar o ficheiro SVG selecionado.';
        setLocalError(msg);
        onValidationError?.(msg);
        return;
      }
    }

    onFileSelect?.(file);

    if (onUpload) {
      const objectUrl = URL.createObjectURL(file);
      setStagedObjectUrl(objectUrl);
      setStagedFileName(file.name);
      try {
        await onUpload(file);
      } finally {
        URL.revokeObjectURL(objectUrl);
        if (!selectedFile) {
          setStagedObjectUrl(null);
        }
      }
    }
  }

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    void processSelectedFile(file);
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    void processSelectedFile(file);
  }

  async function handleClear() {
    setLocalError(null);
    if (onFileSelect) onFileSelect(null);
    setStagedObjectUrl(null);
    setStagedFileName(null);
    if (onRemove) {
      await onRemove();
    }
  }

  return (
    <div className={cn('space-y-4', compact && 'space-y-3')}>
      {(title || description) && (
        <div className="space-y-1">
          {title && (
            <h4 className="text-sm font-semibold tracking-tight text-stone-900 flex items-center gap-2">
              <ImagePlus className="h-4 w-4 text-teal-700 shrink-0" aria-hidden="true" />
              <span>{title}</span>
            </h4>
          )}
          {description && <p className="text-xs text-stone-600 leading-relaxed">{description}</p>}
        </div>
      )}

      <div
        role="button"
        tabIndex={busy ? -1 : 0}
        aria-disabled={busy}
        aria-describedby={`${inputId}-hint`}
        onClick={() => !busy && inputRef.current?.click()}
        onKeyDown={(e) => {
          if (busy) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragEnter={(e) => {
          e.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setDragging(false);
        }}
        onDrop={handleDrop}
        className={cn(
          'rounded-xl border-2 border-dashed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2',
          compact ? 'p-3.5' : 'p-5',
          dragging
            ? 'border-teal-700 bg-teal-50/70'
            : 'border-stone-300 bg-stone-50/80 hover:border-stone-400 hover:bg-stone-50',
          busy && 'opacity-65 cursor-wait'
        )}
      >
        <input
          id={inputId}
          ref={inputRef}
          type="file"
          accept={acceptedMimeList}
          onChange={handleInputChange}
          disabled={busy}
          className="sr-only"
        />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-white border border-stone-200/90 shadow-xs flex items-center justify-center shrink-0 text-teal-700">
              <UploadCloud className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-stone-900">
                {busy
                  ? 'A processar ficheiro...'
                  : stagedFileName
                    ? `Ficheiro selecionado: ${stagedFileName}`
                    : 'Arraste a imagem ou clique para carregar'}
              </p>
              <p id={`${inputId}-hint`} className="text-xs text-stone-500 mt-0.5">
                Formatos aceites: {formatHint} · Máximo {maxSizeMb} MB
              </p>
            </div>
          </div>

          <div
            className="flex items-center gap-2 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
              className={buttonClassName({ variant: 'secondary', size: 'sm', className: 'min-h-[44px]' })}
            >
              {effectivePreviewUrl ? 'Substituir' : 'Selecionar ficheiro'}
            </button>
            {(effectivePreviewUrl && (onRemove || onFileSelect)) && (
              <button
                type="button"
                disabled={busy}
                onClick={handleClear}
                aria-label="Remover logótipo"
                className={buttonClassName({ variant: 'danger', size: 'sm', className: 'min-h-[44px]' })}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Remover</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {localError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900"
        >
          <AlertCircle className="h-4 w-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{localError}</span>
        </div>
      )}

      {/* Live 3-Context Preview Studio */}
      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
          Estúdio de Pré-visualização ao Vivo
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-stone-200/90 bg-white p-3 space-y-2">
            <div className="h-14 rounded-lg border border-stone-100 bg-white flex items-center justify-center px-3">
              <ServiceBrandMark
                name={brandName}
                logoUrl={effectivePreviewUrl}
                serviceKey={serviceKey}
                monogram={fallbackMonogram}
                accentColor={fallbackColor}
                size="md"
                className="border-stone-200/90 bg-white"
              />
            </div>
            <p className="text-[11px] font-medium text-stone-600 text-center">Fundo claro (#FFFFFF)</p>
          </div>

          <div
            className="rounded-xl border border-stone-800 p-3 space-y-2"
            style={{ backgroundColor: '#1C1917' }}
          >
            <div
              className="h-14 rounded-lg border border-stone-800 flex items-center justify-center px-3"
              style={{ backgroundColor: '#1C1917' }}
            >
              <ServiceBrandMark
                name={brandName}
                logoUrl={effectivePreviewUrl}
                serviceKey={serviceKey}
                monogram={fallbackMonogram}
                accentColor={fallbackColor}
                size="md"
                className="border-stone-700 bg-white"
              />
            </div>
            <p className="text-[11px] font-medium text-stone-300 text-center">Fundo escuro (#1C1917)</p>
          </div>

          <div className="rounded-xl border border-stone-200/90 bg-stone-50 p-3 space-y-2">
            <div className="h-14 rounded-lg border border-stone-200/80 bg-white flex items-center justify-center gap-2.5 px-3">
              <ServiceBrandMark
                name={brandName}
                logoUrl={effectivePreviewUrl}
                serviceKey={serviceKey}
                monogram={fallbackMonogram}
                accentColor={fallbackColor}
                size="sm"
                className="h-8 w-8 rounded-lg"
              />
              <span className="text-xs font-semibold text-stone-900 truncate max-w-[110px]">
                {brandName}
              </span>
            </div>
            <p className="text-[11px] font-medium text-stone-600 text-center">Miniatura (32×32 px)</p>
          </div>
        </div>
      </div>
    </div>
  );
}
