'use client';

import React, { useState } from 'react';
import { Card, StatusBadge, TabPanel, Tabs } from '@/components/ui';
import { PERSONA_DATA, type PersonaKey } from './data';

const PERSONA_TABS: { id: PersonaKey; label: string }[] = [
  { id: 'direcao', label: 'Direção e Secretaria' },
  { id: 'docentes', label: 'Docentes' },
  { id: 'estudantes', label: 'Estudantes' },
];

/** Interactive persona switcher presenting tailored operational value per school role. */
export default function PersonaTabs() {
  const [activePersona, setActivePersona] = useState<PersonaKey>('direcao');

  return (
    <section id="perfis" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <span className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            Perfis na Escola
          </span>
          <h2 className="font-heading text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
            O que muda no dia a dia da direção, docentes e estudantes
          </h2>
        </div>

        <Tabs
          idPrefix="landing-persona"
          ariaLabel="Selecionar perfil"
          variant="pills"
          items={PERSONA_TABS}
          value={activePersona}
          onChange={setActivePersona}
          className="self-start"
        />
      </div>

      {PERSONA_TABS.map((tab) => {
        const persona = PERSONA_DATA[tab.id];
        return (
          <TabPanel
            key={tab.id}
            idPrefix="landing-persona"
            tabId={tab.id}
            active={activePersona === tab.id}
          >
            <Card padding="lg" className="rounded-3xl space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
                <div className="space-y-1 max-w-2xl">
                  <h3 className="font-heading text-lg font-bold tracking-tight text-stone-900">
                    {persona.title}
                  </h3>
                  <p className="text-sm text-stone-600 leading-relaxed">{persona.subtitle}</p>
                </div>
                <StatusBadge
                  tone="brand"
                  size="md"
                  className="whitespace-normal max-w-full rounded-xl leading-snug"
                >
                  {persona.highlight}
                </StatusBadge>
              </div>

              <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-5 pt-1">
                {persona.items.map((feat, idx) => (
                  <div
                    key={feat.title}
                    className="border-l-2 border-teal-700 pl-4 py-0.5 space-y-1"
                  >
                    <dt className="flex items-baseline gap-2 text-sm font-semibold text-stone-900">
                      <span className="text-xs tabular-nums font-semibold text-teal-700">
                        0{idx + 1}.
                      </span>
                      <span>{feat.title}</span>
                    </dt>
                    <dd className="text-xs text-stone-600 leading-relaxed">{feat.desc}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          </TabPanel>
        );
      })}
    </section>
  );
}
