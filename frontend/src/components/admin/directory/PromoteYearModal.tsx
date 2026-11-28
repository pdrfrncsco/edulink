'use client';

import React, { useState } from 'react';
import { AlertBanner, Button, FormField, Input, Modal, Textarea } from '@/components/ui';
import { apiJson, type FeedbackState } from '../types';

interface PromoteYearModalProps {
  open: boolean;
  schoolId: string;
  onClose: () => void;
  onFeedback: (fb: FeedbackState | null) => void;
  onPromoted: () => Promise<void>;
}

/** Bulk year-to-year academic enrollment promotion and final-year graduation modal. */
export default function PromoteYearModal({
  open,
  schoolId,
  onClose,
  onFeedback,
  onPromoted,
}: PromoteYearModalProps) {
  const [sourceYear, setSourceYear] = useState('2026/2027');
  const [targetYear, setTargetYear] = useState('2027/2028');
  const [mappingText, setMappingText] = useState('10ª A -> 11ª A\n11ª A -> 12ª A');
  const [graduatingText, setGraduatingText] = useState('12ª A');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schoolId) return;

    const gradeClassMap: Record<string, string> = {};
    mappingText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .forEach((line) => {
        const [fromGrade, toGrade] = line.split('->').map((p) => p.trim());
        if (fromGrade && toGrade) gradeClassMap[fromGrade] = toGrade;
      });

    const graduatingClasses = graduatingText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setSubmitting(true);
    onFeedback(null);
    try {
      const res = await apiJson<{
        promoted_count: number;
        graduated_count: number;
        already_enrolled_count: number;
        target_academic_year: string;
      }>('/directory/enrollments/promote-year/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          school_id: schoolId,
          source_academic_year: sourceYear.trim(),
          target_academic_year: targetYear.trim(),
          grade_class_map: gradeClassMap,
          graduating_classes: graduatingClasses,
        }),
      });
      onFeedback({
        type: 'success',
        message: `Transição para ${res.target_academic_year} concluída: ${res.promoted_count} matrícula(s) promovida(s), ${res.graduated_count} concluída(s) e ${res.already_enrolled_count} já existente(s).`,
      });
      await onPromoted();
      onClose();
    } catch (err: any) {
      onFeedback({ type: 'error', message: err.message || 'Falha na promoção anual.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!submitting}
      size="md"
      eyebrow="Transição de Ano Lectivo"
      title="Promover turmas em massa"
      description="Crie novas matrículas para o próximo ano lectivo mantendo o histórico intacto."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <AlertBanner tone="info">
          Estudantes cujas turmas sejam marcadas como concluintes passam para estado{' '}
          <strong>GRADUATED</strong> (revogando licenças após conclusão). Os restantes avançam para
          o novo ano mantendo o seu e-mail institucional.
        </AlertBanner>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField id="promote-src-year" label="Ano de origem" required>
            {({ id, describedBy }) => (
              <Input
                id={id}
                required
                aria-describedby={describedBy}
                value={sourceYear}
                onChange={(e) => setSourceYear(e.target.value)}
                placeholder="2026/2027"
              />
            )}
          </FormField>
          <FormField id="promote-dst-year" label="Novo ano lectivo" required>
            {({ id, describedBy }) => (
              <Input
                id={id}
                required
                aria-describedby={describedBy}
                value={targetYear}
                onChange={(e) => setTargetYear(e.target.value)}
                placeholder="2027/2028"
              />
            )}
          </FormField>
        </div>

        <FormField
          id="promote-grade-map"
          label="Mapeamento de classes (uma por linha: Origem -> Destino)"
          hint="Turmas não listadas aqui mantêm a mesma designação no novo ano (ex.: docentes)."
        >
          {({ id, describedBy }) => (
            <Textarea
              id={id}
              rows={3}
              aria-describedby={describedBy}
              value={mappingText}
              onChange={(e) => setMappingText(e.target.value)}
            />
          )}
        </FormField>

        <FormField
          id="promote-graduating"
          label="Turmas concluintes / finalistas (separadas por vírgula)"
          hint="Opcional: ex. 12ª A, 12ª B"
        >
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              value={graduatingText}
              onChange={(e) => setGraduatingText(e.target.value)}
            />
          )}
        </FormField>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-stone-200">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button type="submit" loading={submitting}>
            Executar Transição de Ano
          </Button>
        </div>
      </form>
    </Modal>
  );
}
