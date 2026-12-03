'use client';

import React, { useMemo, useState } from 'react';
import { Button, cn } from '@/components/ui';
import { formatKz } from '@/lib/formatters';
import type { TutelaType } from './data';

interface RoiCalculatorProps {
  onOpenDemo: (prefillSchool?: string) => void;
  embedded?: boolean;
}

/** Interactive Kwanza ROI / "Custo Zero" calculator with accessible range sliders. */
export default function RoiCalculator({ onOpenDemo, embedded = false }: RoiCalculatorProps) {
  const [calcStudents, setCalcStudents] = useState(450);
  const [calcTutela, setCalcTutela] = useState<TutelaType>('MED_K12');
  const [cardFeeAoa, setCardFeeAoa] = useState(1500);

  const roiMetrics = useMemo(() => {
    let planName = 'EduLink Essencial';
    let annualPrice = 240000;
    if (calcTutela === 'MESCTI_HIGHER_ED' || calcStudents > 1500) {
      planName = 'EduLink Campus';
      annualPrice = 1200000;
    } else if (calcStudents > 400) {
      planName = 'EduLink Pro';
      annualPrice = 480000;
    }

    const costPerStudentYear = annualPrice / Math.max(calcStudents, 1);
    const totalCardRevenue = calcStudents * cardFeeAoa;
    const netSurplus = totalCardRevenue - annualPrice;
    const agencySavingsMin = 500000;

    return {
      planName,
      annualPrice,
      costPerStudentYear,
      totalCardRevenue,
      netSurplus,
      agencySavingsMin,
    };
  }, [calcStudents, calcTutela, cardFeeAoa]);

  const content = (
    <div className="rounded-3xl border border-stone-200/90 bg-stone-50/70 p-6 sm:p-10 shadow-xs grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
      <div className="lg:col-span-6 space-y-6">
        <div className="space-y-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            Cálculo por Estudante
          </span>
          <h3 className="font-heading text-xl sm:text-2xl font-bold text-stone-900 tracking-tight">
            Simular o custo anual por estudante
          </h3>
          <p className="text-sm text-stone-600 leading-relaxed">
            Ao incluir o cartão escolar e o e-mail institucional na taxa de matrícula ou emissão de
            cartão, a instituição cobre a anuidade sem pressionar a tesouraria.
          </p>
        </div>

        <div className="space-y-5 bg-white rounded-2xl p-5 border border-stone-200">
            <div>
              <div className="flex justify-between text-xs font-bold text-stone-800 mb-1.5">
                <label htmlFor="calc-students">Número de Estudantes Ativos</label>
                <span className="tabular-nums font-semibold text-teal-800">
                  {calcStudents.toLocaleString('pt-AO')} alunos
                </span>
              </div>
              <input
                id="calc-students"
                type="range"
                min={100}
                max={3000}
                step={50}
                value={calcStudents}
                aria-valuetext={`${calcStudents.toLocaleString('pt-AO')} alunos`}
                onChange={(e) => setCalcStudents(Number(e.target.value))}
                className="edulink-range w-full cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-stone-500 mt-1">
                <span>100</span>
                <span>500</span>
                <span>1.500</span>
                <span>3.000</span>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-bold text-stone-800 mb-1.5">
                <label htmlFor="calc-card-fee">
                  Taxa anual de Cartão Digital/Matrícula (opcional)
                </label>
                <span className="tabular-nums font-semibold text-teal-800">{formatKz(cardFeeAoa)} / aluno</span>
              </div>
              <input
                id="calc-card-fee"
                type="range"
                min={0}
                max={3500}
                step={250}
                value={cardFeeAoa}
                aria-valuetext={`${formatKz(cardFeeAoa)} por aluno`}
                onChange={(e) => setCardFeeAoa(Number(e.target.value))}
                className="edulink-range w-full cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-stone-500 mt-1">
                <span>0 Kz (absorvido pela escola)</span>
                <span>1.500 Kz</span>
                <span>3.500 Kz</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-xs font-bold text-stone-700">Tipo de Instituição:</span>
              <div
                role="group"
                aria-label="Tipo de instituição para cálculo do plano"
                className="inline-flex rounded-xl bg-white border border-stone-200 p-1 text-xs font-semibold"
              >
                <button
                  type="button"
                  aria-pressed={calcTutela === 'MED_K12'}
                  onClick={() => setCalcTutela('MED_K12')}
                  className={cn(
                    'min-h-[36px] px-3 py-1 rounded-lg transition',
                    calcTutela === 'MED_K12' ? 'bg-teal-700 text-white' : 'text-stone-600'
                  )}
                >
                  Colégio / Instituto (MED)
                </button>
                <button
                  type="button"
                  aria-pressed={calcTutela === 'MESCTI_HIGHER_ED'}
                  onClick={() => setCalcTutela('MESCTI_HIGHER_ED')}
                  className={cn(
                    'min-h-[36px] px-3 py-1 rounded-lg transition',
                    calcTutela === 'MESCTI_HIGHER_ED' ? 'bg-teal-700 text-white' : 'text-stone-600'
                  )}
                >
                  Universidade/IES
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="rounded-3xl bg-stone-900 border border-stone-800 text-white p-6 sm:p-8 space-y-5 shadow-sm">
            <div className="flex items-center justify-between gap-2 border-b border-stone-800 pb-4">
              <div>
                <span className="text-[11px] uppercase tracking-wider text-teal-300 font-semibold block">
                  Plano Indicado
                </span>
                <p className="font-heading text-xl font-bold tracking-tight">{roiMetrics.planName}</p>
              </div>
              <div className="text-right">
                <p className="font-heading text-2xl font-bold tabular-nums text-teal-300">
                  {formatKz(roiMetrics.annualPrice)}
                </p>
                <span className="text-[11px] text-stone-400">por ano lectivo</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div className="rounded-2xl bg-stone-800/80 border border-stone-700 p-4">
                <span className="text-stone-300 block">Custo diluído por aluno/ano</span>
                <p className="font-heading text-lg font-bold tabular-nums text-white mt-1">
                  {formatKz(roiMetrics.costPerStudentYear)}
                </p>
                <span className="text-[11px] tabular-nums text-teal-300">
                  aprox. {formatKz(roiMetrics.costPerStudentYear / 12)} / mês
                </span>
              </div>

              <div className="rounded-2xl bg-stone-800/80 border border-stone-700 p-4">
                <span className="text-stone-300 block">Poupança face a agência web</span>
                <p className="font-heading text-lg font-bold tabular-nums text-emerald-300 mt-1">
                  +{formatKz(roiMetrics.agencySavingsMin)}
                </p>
                <span className="text-[11px] text-stone-300">Site, SSL e DNS incluídos</span>
              </div>
            </div>

            <div className="rounded-2xl bg-stone-800 border border-stone-700 p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-stone-300">Receita anual do Cartão Digital:</span>
                <span className="tabular-nums font-bold text-white">
                  {formatKz(roiMetrics.totalCardRevenue)}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm pt-1 border-t border-stone-700">
                <span className="font-semibold text-white">
                  {roiMetrics.netSurplus >= 0
                    ? 'Saldo Líquido para a Escola:'
                    : 'Custo Líquido Anual:'}
                </span>
                <span
                  className={cn(
                    'tabular-nums font-bold',
                    roiMetrics.netSurplus >= 0 ? 'text-emerald-300' : 'text-amber-300'
                  )}
                >
                  {roiMetrics.netSurplus >= 0 ? '+' : ''}
                  {formatKz(Math.abs(roiMetrics.netSurplus))}
                </span>
              </div>
            </div>

            <Button
              type="button"
              size="lg"
              fullWidth
              onClick={() => onOpenDemo()}
              className="bg-teal-700 text-white hover:bg-teal-600 font-semibold min-h-[44px]"
            >
              Calcular proposta para {calcStudents.toLocaleString('pt-AO')} alunos
            </Button>
          </div>
        </div>
      </div>
  );

  if (embedded) {
    return content;
  }

  return (
    <section id="calculadora" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      {content}
    </section>
  );
}
