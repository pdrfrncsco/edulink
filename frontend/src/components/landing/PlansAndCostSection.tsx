'use client';

import React, { useEffect, useState } from 'react';
import { Calculator, Layers } from 'lucide-react';
import { StatusBadge, TabPanel, Tabs, type TabOption } from '@/components/ui';
import PricingSection from './PricingSection';
import RoiCalculator from './RoiCalculator';

interface PlansAndCostSectionProps {
  onOpenDemo: (prefillSchool?: string) => void;
}

type PlansTab = 'plans' | 'calculator';

const TAB_ITEMS: TabOption<PlansTab>[] = [
  {
    id: 'plans',
    label: 'Planos em Kwanzas',
    icon: <Layers className="h-3.5 w-3.5" aria-hidden="true" />,
  },
  {
    id: 'calculator',
    label: 'Simular Custo por Estudante',
    icon: <Calculator className="h-3.5 w-3.5" aria-hidden="true" />,
  },
];

/**
 * Unified commercial tiers & interactive Kwanza ROI simulator section.
 * Reduces vertical scrolling while keeping direct links (`#planos` / `#calculadora`) operational.
 */
export default function PlansAndCostSection({ onOpenDemo }: PlansAndCostSectionProps) {
  const [activeTab, setActiveTab] = useState<PlansTab>('plans');

  useEffect(() => {
    const syncHash = () => {
      if (window.location.hash === '#calculadora') {
        setActiveTab('calculator');
      } else if (window.location.hash === '#planos') {
        setActiveTab('plans');
      }
    };
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  }, []);

  return (
    <section id="planos" className="bg-white border-y border-stone-200 py-14 scroll-mt-20">
      <span id="calculadora" className="sr-only scroll-mt-20" aria-hidden="true" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <span className="text-xs font-semibold uppercase tracking-wider text-teal-700">
              Investimento Transparente em AOA
            </span>
            <h2 className="font-heading text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
              Planos institucionais e simulação por estudante
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              Consulte os pacotes anuais em Kwanzas ou calcule o custo diluído por aluno ao integrar
              o Cartão Digital na matrícula.
            </p>
          </div>

          <StatusBadge tone="warning" size="md" className="rounded-2xl px-4 py-2.5 whitespace-normal self-start lg:self-auto">
            Isenção parcial ou total da taxa de arranque nos 10 primeiros colégios piloto em Luanda
          </StatusBadge>
        </div>

        <Tabs
          items={TAB_ITEMS}
          value={activeTab}
          onChange={setActiveTab}
          ariaLabel="Alternar entre planos em Kwanzas e simulador de custo por estudante"
          idPrefix="landing-plans-cost"
          variant="pills"
        />

        <TabPanel idPrefix="landing-plans-cost" tabId="plans" active={activeTab === 'plans'}>
          <PricingSection embedded onOpenDemo={onOpenDemo} />
        </TabPanel>

        <TabPanel idPrefix="landing-plans-cost" tabId="calculator" active={activeTab === 'calculator'}>
          <RoiCalculator embedded onOpenDemo={onOpenDemo} />
        </TabPanel>
      </div>
    </section>
  );
}
