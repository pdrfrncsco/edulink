'use client';

import React from 'react';
import { Button, ButtonLink, StatusBadge } from '@/components/ui';

interface LandingHeroProps {
  onOpenDemo: (prefillSchool?: string) => void;
}

/** Primary editorial above-the-fold Hero section introducing EduLink before the interactive simulator. */
export default function LandingHero({ onOpenDemo }: LandingHeroProps) {
  return (
    <section
      aria-labelledby="landing-hero-heading"
      className="bg-stone-50 border-b border-stone-200/90"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        <div className="lg:col-span-6 space-y-6">
          <StatusBadge tone="brand" size="md" dot className="px-3.5 py-1">
            Ano Lectivo 2026/2027 · Angola · Faturação AGT
          </StatusBadge>

          <h1
            id="landing-hero-heading"
            className="font-heading text-3xl sm:text-5xl font-bold tracking-tight text-stone-900 leading-[1.1]"
          >
            Domínio <span className="font-mono text-teal-700">.edu.ao</span> e identidade digital
            escolar
          </h1>

          <p className="text-base sm:text-lg text-stone-600 leading-relaxed max-w-xl">
            Com o Alvará do MED ou MESCTI, tratamos do registo na DNS.AO, publicamos o site oficial,
            ativamos as contas Google Workspace, Microsoft 365 e Canva Educação e preparamos o dossiê
            da <strong className="font-semibold text-stone-900">APD (Lei n.º 22/11)</strong>, tudo
            liquidado em Kwanzas.
          </p>

          <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 pt-1">
            <Button
              type="button"
              size="lg"
              onClick={() => onOpenDemo()}
              className="w-full sm:w-auto whitespace-normal text-center"
            >
              Agendar apresentação com a direção
            </Button>
            <ButtonLink
              href="#simulador"
              variant="outline"
              size="lg"
              className="w-full sm:w-auto px-6 font-semibold text-stone-800 whitespace-normal text-center"
            >
              Simular domínio da escola
            </ButtonLink>
          </div>

          <dl className="grid grid-cols-3 gap-4 pt-5 border-t border-stone-200/90 text-xs">
            <div>
              <dt className="font-heading text-base sm:text-xl font-bold tracking-tight text-stone-900">
                Na hora
              </dt>
              <dd className="text-stone-600 mt-0.5">Site provisório de demonstração</dd>
            </div>
            <div>
              <dt className="font-heading text-base sm:text-xl font-bold tracking-tight text-stone-900">
                Em Kwanzas
              </dt>
              <dd className="text-stone-600 mt-0.5">Multicaixa Express, KWiK e Fatura AGT</dd>
            </div>
            <div>
              <dt className="font-heading text-base sm:text-xl font-bold tracking-tight text-stone-900">
                Lei n.º 22/11
              </dt>
              <dd className="text-stone-600 mt-0.5">Dossiê APD e termos parentais</dd>
            </div>
          </dl>
        </div>

        <div className="lg:col-span-6">
          <figure className="rounded-3xl border border-stone-200/90 bg-white p-2.5 shadow-sm">
            <img
              src="/images/hero-edulink-angola.jpg"
              alt="Docente e estudantes em sala de estudo utilizando portáteis e cadernos com o apoio da plataforma EduLink Angola"
              width={1200}
              height={896}
              fetchPriority="high"
              className="w-full h-auto aspect-[4/3] object-cover object-center rounded-2xl bg-stone-100"
            />
          </figure>
        </div>
      </div>
    </section>
  );
}
