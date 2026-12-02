import React from 'react';
import { ServiceBrandMark } from '@/components/ui';
import { ButtonLink } from '@/components/ui/ButtonLink';
import type { PublicSchoolData } from '@/lib/siteServerContext';

interface SchoolSiteHeroProps {
  school: PublicSchoolData;
  isHigherEd: boolean;
  brandColor: string;
  brandForeground: string;
  portalUrl: string;
  privacyHref: string;
}

/** Public institutional hero section presenting accreditation badge, mission, and actions. */
export default function SchoolSiteHero({
  school,
  isHigherEd,
  brandColor,
  brandForeground,
  portalUrl,
  privacyHref,
}: SchoolSiteHeroProps) {
  const displayHost = school.domain || school.effective_site_host;
  return (
    <section className="bg-white border border-stone-200/90 rounded-3xl p-5 sm:p-10 shadow-xs space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-1 rounded-2xl text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 max-w-full">
          <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
          <span>{isHigherEd ? 'Acreditada MESCTI' : 'Acreditada pelo MED'}</span>
          {displayHost && (
            <span className="font-mono text-emerald-900 break-all">{displayHost}</span>
          )}
        </div>
        {school.logo_url && (
          <ServiceBrandMark
            name={school.name}
            logoUrl={school.logo_url}
            accentColor={brandColor}
            size="md"
            className="rounded-xl"
          />
        )}
      </div>

      <h2 className="font-heading text-2xl sm:text-4xl font-bold text-stone-900 tracking-tight max-w-3xl">
        {school.name}: Ensino e Identidade Académica Digital
      </h2>

      <p className="text-stone-600 text-sm sm:text-lg max-w-2xl leading-relaxed">
        {school.about_text ||
          'Instituição de ensino oficialmente acreditada em Angola, com portal institucional, contas académicas e cartão verificável por QR Code para estudantes e docentes.'}
      </p>

      <div className="pt-2 flex flex-col sm:flex-row sm:flex-wrap gap-3">
        <ButtonLink
          href={portalUrl}
          size="lg"
          className="w-full sm:w-auto px-5 font-semibold whitespace-normal text-center hover:opacity-95"
          style={{ backgroundColor: brandColor, color: brandForeground }}
        >
          Aceder ao Cartão Digital e Webmail
        </ButtonLink>
        <ButtonLink
          href="#acreditacao"
          variant="outline"
          size="lg"
          className="w-full sm:w-auto px-5 font-semibold whitespace-normal text-center"
        >
          Ver Alvará e Acreditação
        </ButtonLink>
        <ButtonLink
          href={privacyHref}
          variant="ghost"
          size="lg"
          className="w-full sm:w-auto px-5 whitespace-normal text-center"
        >
          Privacidade (APD)
        </ButtonLink>
      </div>
    </section>
  );
}
