'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Building2 } from 'lucide-react';
import { getContrastTextColor } from '@/lib/formatters';
import { cn } from './cn';

export type DigitalServiceKey =
  | 'google_workspace'
  | 'microsoft_365'
  | 'canva_education'
  | 'github_education'
  | string;

export interface ServiceBrandMarkProps {
  name: string;
  logoUrl?: string | null;
  serviceKey?: DigitalServiceKey | null;
  monogram?: string;
  accentColor?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  imgClassName?: string;
}

const SIZE_CLASSES: Record<NonNullable<ServiceBrandMarkProps['size']>, string> = {
  xs: 'h-7 w-7 rounded-lg text-[11px]',
  sm: 'h-8 w-8 rounded-lg text-xs',
  md: 'h-10 w-10 rounded-xl text-sm',
  lg: 'h-12 w-12 rounded-xl text-base',
};

function renderServiceFallbackSvg(serviceKey?: string | null) {
  switch ((serviceKey || '').toLowerCase()) {
    case 'google_workspace':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M21.6 12.23c0-.71-.06-1.4-.18-2.06H12v3.9h5.38a4.6 4.6 0 0 1-2 3.02v2.5h3.24c1.9-1.75 2.98-4.32 2.98-7.36Z"
          />
          <path
            fill="#34A853"
            d="M12 22c2.7 0 4.97-.9 6.62-2.41l-3.24-2.5c-.9.6-2.04.96-3.38.96-2.6 0-4.8-1.76-5.59-4.12H3.06v2.58A9.99 9.99 0 0 0 12 22Z"
          />
          <path
            fill="#FBBC05"
            d="M6.41 13.93A6.01 6.01 0 0 1 6.1 12c0-.67.11-1.32.31-1.93V7.49H3.06A9.99 9.99 0 0 0 2 12c0 1.61.39 3.14 1.06 4.51l3.35-2.58Z"
          />
          <path
            fill="#EA4335"
            d="M12 5.95c1.47 0 2.79.5 3.83 1.5l2.87-2.87C16.96 2.99 14.7 2 12 2A9.99 9.99 0 0 0 3.06 7.49l3.35 2.58C7.2 7.71 9.4 5.95 12 5.95Z"
          />
        </svg>
      );
    case 'microsoft_365':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <rect x="3" y="3" width="8.2" height="8.2" rx="1" fill="#F25022" />
          <rect x="12.8" y="3" width="8.2" height="8.2" rx="1" fill="#7FBA00" />
          <rect x="3" y="12.8" width="8.2" height="8.2" rx="1" fill="#00A4EF" />
          <rect x="12.8" y="12.8" width="8.2" height="8.2" rx="1" fill="#FFB900" />
        </svg>
      );
    case 'canva_education':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#0D9488" />
          <path
            fill="#FFFFFF"
            d="M15.4 14.3a4.2 4.2 0 1 1-.3-5.2l-1.5 1.3a2.2 2.2 0 1 0 .2 2.7l1.6 1.2Z"
          />
        </svg>
      );
    case 'github_education':
      return (
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-stone-900" fill="currentColor" aria-hidden="true">
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M12 2C6.48 2 2 6.59 2 12.25c0 4.53 2.87 8.37 6.84 9.73.5.09.68-.22.68-.49 0-.24-.01-1.05-.01-1.91-2.78.62-3.37-1.22-3.37-1.22-.45-1.19-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .08 1.53 1.06 1.53 1.06.9 1.57 2.35 1.12 2.92.85.09-.66.35-1.12.64-1.37-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.73 0 0 .84-.28 2.75 1.05A9.3 9.3 0 0 1 12 6.84c.85 0 1.71.12 2.5.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.42.2 2.47.1 2.73.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.47-.01 2.81 0 .27.18.59.69.49A10.27 10.27 0 0 0 22 12.25C22 6.59 17.52 2 12 2Z"
          />
        </svg>
      );
    default:
      return null;
  }
}

/** Renders an uploaded brand logo safely with a vector/monogram fallback on missing or broken URLs. */
export function ServiceBrandMark({
  name,
  logoUrl,
  serviceKey,
  monogram,
  accentColor,
  size = 'md',
  className,
  imgClassName,
}: ServiceBrandMarkProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    // Catch errors that fired during SSR before React hydration attached onError.
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth === 0) {
      setImgFailed(true);
    }
  }, [logoUrl]);

  const showUploadedImage = Boolean(logoUrl) && !imgFailed;
  const fallbackSvg = renderServiceFallbackSvg(serviceKey);
  const labelInitial =
    (monogram || name || 'E')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] || '')
      .join('')
      .toUpperCase() || 'E';

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center overflow-hidden border border-stone-200/90 bg-white font-semibold',
        SIZE_CLASSES[size],
        className
      )}
    >
      {showUploadedImage ? (
        <img
          ref={imgRef}
          src={logoUrl!}
          alt={`Logótipo de ${name}`}
          onError={() => setImgFailed(true)}
          className={cn('h-full w-full object-contain p-1', imgClassName)}
        />
      ) : fallbackSvg ? (
        fallbackSvg
      ) : accentColor ? (
        <span
          className="flex h-full w-full items-center justify-center font-bold"
          style={{
            backgroundColor: accentColor,
            color: getContrastTextColor(accentColor),
          }}
          aria-hidden="true"
        >
          {labelInitial}
        </span>
      ) : (
        <Building2 className="h-4 w-4 text-stone-500" aria-hidden="true" />
      )}
    </span>
  );
}
