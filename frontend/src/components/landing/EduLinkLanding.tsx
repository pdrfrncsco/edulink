'use client';

import React, { useMemo, useState } from 'react';
import { Button, ButtonLink } from '@/components/ui';
import { slugifySchool } from '@/lib/formatters';
import {
  ADMIN_URL,
  HOW_IT_WORKS_STEPS,
  PORTAL_URL,
  PROBLEM_HIGHLIGHTS,
  ROOT_DOMAIN,
  type TutelaType,
} from './data';
import DemoModal from './DemoModal';
import FaqAccordion from './FaqAccordion';
import HeroSimulator from './HeroSimulator';
import LandingHero from './LandingHero';
import LandingNavbar from './LandingNavbar';
import PersonaTabs from './PersonaTabs';
import PricingSection from './PricingSection';
import RoiCalculator from './RoiCalculator';
import ShowcaseLogoStrip from './ShowcaseLogoStrip';

/** Commercial landing page composed from modular accessible sections. */
export default function EduLinkLanding() {
  const [simSchoolName, setSimSchoolName] = useState('');
  const [simTutela, setSimTutela] = useState<TutelaType>('MED_K12');
  const [simColor, setSimColor] = useState('#0F766E');
  const [demoModalOpen, setDemoModalOpen] = useState(false);
  const [demoPrefillSchool, setDemoPrefillSchool] = useState('');

  const simSlug = useMemo(() => slugifySchool(simSchoolName, 'sua-escola'), [simSchoolName]);
  const simEduDomain = `${simSlug}.edu.ao`;
  const simPreviewDomain = `${simSlug}.${ROOT_DOMAIN}`;

  const openDemoWithContext = (prefillSchool?: string) => {
    setDemoPrefillSchool(prefillSchool || simSchoolName);
    setDemoModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 flex flex-col">
      <LandingNavbar />

      <main className="flex-1">
        <LandingHero onOpenDemo={openDemoWithContext} />

        <HeroSimulator
          simSchoolName={simSchoolName}
          simTutela={simTutela}
          simColor={simColor}
          simEduDomain={simEduDomain}
          simPreviewDomain={simPreviewDomain}
          onChangeSchoolName={setSimSchoolName}
          onChangeTutela={setSimTutela}
          onChangeColor={setSimColor}
          onOpenDemo={openDemoWithContext}
        />

        {/* 4 Core Barriers Eliminated */}
        <section className="bg-stone-900 text-stone-100 py-10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {PROBLEM_HIGHLIGHTS.map((item) => (
                <div key={item.tag} className="space-y-1.5 border-l-2 border-teal-500 pl-4">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-teal-400">
                    {item.tag}
                  </span>
                  <h2 className="text-sm font-bold text-white">{item.title}</h2>
                  <p className="text-xs text-stone-300 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <ShowcaseLogoStrip />

        <PersonaTabs />

        {/* 4-Step Activation Process */}
        <section id="como-funciona" className="bg-white border-y border-stone-200/90 py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="max-w-2xl space-y-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-teal-700">
                Etapas de Ativação na Escola
              </span>
              <h2 className="font-heading text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
                Da entrega do Alvará às contas ativas em 4 etapas
              </h2>
              <p className="text-sm text-stone-600 leading-relaxed">
                A titularidade do domínio e das contas permanece sempre em nome da instituição. A
                equipa EduLink trata da configuração técnica e do dossiê documental.
              </p>
            </div>

            <ol className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              {HOW_IT_WORKS_STEPS.map((item, idx) => (
                <li
                  key={item.title}
                  className="rounded-2xl border border-stone-200/90 bg-stone-50 p-5 flex flex-col justify-between space-y-4 shadow-xs"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-full bg-teal-50 border border-teal-200 text-teal-800">
                        {item.step}
                      </span>
                      <span className="text-xs tabular-nums font-semibold text-stone-500">0{idx + 1}</span>
                    </div>
                    <h3 className="font-heading text-base font-bold tracking-tight text-stone-900">
                      {item.title}
                    </h3>
                    <p className="text-xs text-stone-600 leading-relaxed">{item.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <RoiCalculator onOpenDemo={openDemoWithContext} />

        <PricingSection onOpenDemo={openDemoWithContext} />

        <FaqAccordion />

        {/* Final Call To Action */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
          <div className="rounded-3xl bg-stone-900 border border-stone-800 text-white p-8 sm:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 shadow-sm">
            <div className="space-y-2 max-w-2xl">
              <span className="text-xs font-semibold uppercase tracking-wider text-teal-300">
                Ano Lectivo 2026/2027
              </span>
              <h2 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight">
                Prepare o domínio <span className="font-mono">.edu.ao</span> antes das próximas matrículas
              </h2>
              <p className="text-sm text-stone-300 leading-relaxed">
                Registe a secretaria para configurar o site institucional ou agende uma apresentação
                presencial em Luanda ou por videochamada.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Button
                type="button"
                size="lg"
                onClick={() => openDemoWithContext()}
                className="bg-teal-700 text-white hover:bg-teal-800 font-semibold min-h-[44px]"
              >
                Agendar apresentação com a direção
              </Button>
              <ButtonLink
                href={ADMIN_URL}
                variant="outline"
                size="lg"
                className="border-stone-700 bg-stone-800 text-white font-semibold hover:bg-stone-700 px-6 min-h-[44px]"
              >
                Abrir conta da secretaria
              </ButtonLink>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-stone-200 bg-white py-10 text-xs text-stone-600">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-teal-700 text-white font-bold flex items-center justify-center">
              E
            </span>
            <p>
              <strong>EduLink Angola</strong> © {new Date().getFullYear()} · Identidade digital,
              domínio .edu.ao e licenças educativas em Angola.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 font-semibold text-stone-600">
            <a href={ADMIN_URL} className="hover:text-teal-800 py-1">
              Secretaria Escolar
            </a>
            <a href={PORTAL_URL} className="hover:text-teal-800 py-1">
              Portal PWA
            </a>
            <a href="/verify" className="hover:text-teal-800 py-1">
              Verificar Cartão QR
            </a>
            <a href="#faq" className="hover:text-teal-800 py-1">
              Conformidade APD
            </a>
          </div>
        </div>
      </footer>

      <DemoModal
        open={demoModalOpen}
        initialSchool={demoPrefillSchool}
        onClose={() => setDemoModalOpen(false)}
      />
    </div>
  );
}
