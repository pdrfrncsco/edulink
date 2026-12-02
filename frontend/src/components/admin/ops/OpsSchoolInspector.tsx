'use client';

import React from 'react';
import { Card } from '@/components/ui';
import type { OnboardingDocumentItem, School } from '../types';
import AccreditationReadinessCard from '../onboarding/AccreditationReadinessCard';
import OpsDocumentReviewTable from './OpsDocumentReviewTable';
import OpsPipelineFlagsForm, { type OpsPipelinePayload } from './OpsPipelineFlagsForm';

interface OpsSchoolInspectorProps {
  selectedSchool: School;
  documents: OnboardingDocumentItem[];
  busyId: string | null;
  loadingDocs?: boolean;
  onReviewDocument: (
    doc: OnboardingDocumentItem,
    decision: 'APPROVED' | 'REJECTED',
    notes: string
  ) => Promise<void>;
  onSavePipeline: (payload: OpsPipelinePayload) => Promise<void>;
  onOpenDocError?: (message: string) => void;
}

/** Backoffice document review queue, turnkey domain/accreditation pipeline, and school feature flags. */
export default function OpsSchoolInspector({
  selectedSchool,
  documents,
  busyId,
  loadingDocs = false,
  onReviewDocument,
  onSavePipeline,
  onOpenDocError,
}: OpsSchoolInspectorProps) {
  return (
    <Card padding="md" className="space-y-5">
      <div>
        <h2 className="font-heading text-base font-bold tracking-tight text-stone-900">
          3. Revisão Documental, Ativação e Módulos: {selectedSchool.name}
        </h2>
        <p className="text-xs text-stone-600">
          Valide os comprovativos submetidos no cadastro, atualize os estados de ativação técnica e
          configure os módulos das Fases 2 e 3 para esta instituição.
        </p>
      </div>

      <AccreditationReadinessCard
        readiness={selectedSchool.accreditation_readiness}
        schoolName={selectedSchool.name}
      />

      <OpsDocumentReviewTable
        documents={documents}
        busyId={busyId}
        loadingDocs={loadingDocs}
        onReviewDocument={onReviewDocument}
        onOpenError={onOpenDocError}
      />

      <OpsPipelineFlagsForm
        selectedSchool={selectedSchool}
        busy={busyId === selectedSchool.id}
        onSavePipeline={onSavePipeline}
      />
    </Card>
  );
}
