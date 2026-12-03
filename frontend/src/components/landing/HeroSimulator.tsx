'use client';

import React from 'react';
import { ButtonLink } from '@/components/ui';
import SimulatorPreviewCard from './SimulatorPreviewCard';
import { ADMIN_URL, type TutelaType } from './data';

interface HeroSimulatorProps {
  simSchoolName: string;
  simTutela: TutelaType;
  simColor: string;
  simEduDomain: string;
  simPreviewDomain: string;
  onChangeSchoolName: (value: string) => void;
  onChangeTutela: (value: TutelaType) => void;
  onChangeColor: (hex: string) => void;
  onOpenDemo: (prefillSchool?: string) => void;
}

/** Interactive `.edu.ao` domain, school identity card, and cloud eligibility simulator section. */
export default function HeroSimulator({
  simSchoolName,
  simTutela,
  simColor,
  simEduDomain,
  simPreviewDomain,
  onChangeSchoolName,
  onChangeTutela,
  onChangeColor,
  onOpenDemo,
}: HeroSimulatorProps) {
  return (
    <section
      id="simulador"
      aria-labelledby="simulator-section-heading"
      className="bg-white border-b border-stone-200/90 py-14 lg:py-16"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        <div className="lg:col-span-5 space-y-5">
          <div className="space-y-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-teal-700">
              Simulador
            </span>
            <h2
              id="simulator-section-heading"
              className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-stone-900"
            >
              Veja antes de contratar como ficam o domínio e o cartão dos alunos
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              Escreva o nome da instituição, selecione a tutela do MED ou MESCTI e escolha a cor
              principal para testar o endereço <span className="font-mono">.edu.ao</span> e o cartão
              digital no telemóvel.
            </p>
          </div>

          <ol className="space-y-3 border-t border-stone-200/80 pt-4 text-xs text-stone-700">
            <li className="flex items-baseline gap-2.5">
              <span className="tabular-nums font-semibold text-teal-700">01.</span>
              <span>Geramos automaticamente a sugestão do domínio oficial e de demonstração.</span>
            </li>
            <li className="flex items-baseline gap-2.5">
              <span className="tabular-nums font-semibold text-teal-700">02.</span>
              <span>
                Verificamos a elegibilidade gratuita de Canva Educação para ensino K-12 (MED) vs.
                IES (MESCTI).
              </span>
            </li>
            <li className="flex items-baseline gap-2.5">
              <span className="tabular-nums font-semibold text-teal-700">03.</span>
              <span>Validamos o contraste legível do cartão digital para uso na portaria e em parceiros.</span>
            </li>
          </ol>

          <div className="pt-1">
            <ButtonLink
              href={ADMIN_URL}
              variant="outline"
              size="md"
              className="font-semibold text-stone-800"
            >
              Abrir conta da secretaria
            </ButtonLink>
          </div>
        </div>

        <div className="lg:col-span-7">
          <SimulatorPreviewCard
            simSchoolName={simSchoolName}
            simTutela={simTutela}
            simColor={simColor}
            simEduDomain={simEduDomain}
            simPreviewDomain={simPreviewDomain}
            onChangeSchoolName={onChangeSchoolName}
            onChangeTutela={onChangeTutela}
            onChangeColor={onChangeColor}
            onOpenDemo={onOpenDemo}
          />
        </div>
      </div>
    </section>
  );
}
