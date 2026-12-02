'use client';

import React, { useEffect, useState } from 'react';
import { API_BASE } from '@/lib/auth';
import { ServiceBrandMark } from '@/components/ui';
import type { PublicShowcasePartner } from '@/components/admin/types';

interface ShowcaseTile {
  id: string;
  name: string;
  discountLabel: string;
  serviceKey?: string | null;
  logoUrl?: string | null;
  kindLabel: string;
}

const DEFAULT_DIGITAL_SERVICES: ShowcaseTile[] = [
  {
    id: 'fallback-google',
    name: 'Google Workspace for Education',
    discountLabel: 'E-mail @escola.edu.ao & Classroom',
    serviceKey: 'google_workspace',
    logoUrl: null,
    kindLabel: 'Serviço Cloud',
  },
  {
    id: 'fallback-microsoft',
    name: 'Microsoft 365 Education (A1)',
    discountLabel: 'Word, Teams & OneDrive',
    serviceKey: 'microsoft_365',
    logoUrl: null,
    kindLabel: 'Serviço Cloud',
  },
  {
    id: 'fallback-canva',
    name: 'Canva Educação & Campus',
    discountLabel: 'Gratuito K-12 MED',
    serviceKey: 'canva_education',
    logoUrl: null,
    kindLabel: 'Ferramenta Pedagógica',
  },
  {
    id: 'fallback-github',
    name: 'GitHub Education',
    discountLabel: 'Student Pack & Global Campus',
    serviceKey: 'github_education',
    logoUrl: null,
    kindLabel: 'Desenvolvimento',
  },
];

/** Public logo strip syncing uploaded digital service & partner logos with safe SVG fallbacks. */
export default function ShowcaseLogoStrip() {
  const [tiles, setTiles] = useState<ShowcaseTile[]>(DEFAULT_DIGITAL_SERVICES);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/benefits/public-showcase/`)
      .then((res) => (res.ok ? res.json() : []))
      .then((items: PublicShowcasePartner[]) => {
        if (cancelled || !Array.isArray(items) || items.length === 0) return;

        const uploadedByService = new Map<string, PublicShowcasePartner>();
        const extraItems: ShowcaseTile[] = [];

        for (const item of items) {
          if (item.service_key && item.partner_kind === 'DIGITAL_SERVICE') {
            uploadedByService.set(item.service_key, item);
          } else {
            extraItems.push({
              id: item.id,
              name: item.name,
              discountLabel: item.discount_label,
              serviceKey: item.service_key,
              logoUrl: item.logo_url,
              kindLabel:
                item.partner_kind === 'DIGITAL_SERVICE' ? 'Serviço Digital' : 'Clube Angola',
            });
          }
        }

        const mergedDefaults = DEFAULT_DIGITAL_SERVICES.map((base) => {
          const match = base.serviceKey ? uploadedByService.get(base.serviceKey) : undefined;
          return match
            ? {
                ...base,
                id: match.id,
                name: match.name || base.name,
                discountLabel: match.discount_label || base.discountLabel,
                logoUrl: match.logo_url,
              }
            : base;
        });

        setTiles([...mergedDefaults, ...extraItems]);
      })
      .catch(() => {
        // Offline / API startup: gracefully keep default SVG ecosystem strip.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section
      aria-label="Serviços digitais acreditados e parceiros em Angola"
      className="bg-white border-b border-stone-200/90 py-8"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-heading text-xs font-semibold uppercase tracking-wider text-stone-500">
            Serviços Académicos e Parceiros em Angola
          </h2>
          <span className="text-xs text-stone-500">
            Integrado com domínio oficial <span className="font-mono text-stone-700">.edu.ao</span> e
            Passaporte QR
          </span>
        </div>

        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {tiles.map((tile) => (
            <li
              key={tile.id}
              className="rounded-2xl border border-stone-200/90 bg-stone-50/70 px-3.5 py-3 flex items-center gap-3 shadow-xs"
            >
              <ServiceBrandMark
                name={tile.name}
                logoUrl={tile.logoUrl}
                serviceKey={tile.serviceKey}
                size="sm"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-stone-900 truncate">{tile.name}</p>
                <p className="text-[11px] text-stone-600 truncate">{tile.discountLabel}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
