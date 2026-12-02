import React from 'react';
import { ServiceBrandMark } from '@/components/ui';

interface SchoolEcosystemGridProps {
  mailDomain: string;
  isCanvaFree: boolean;
  serviceLogos?: Record<string, string | null>;
}

/** Public overview of Google Workspace, Microsoft 365 A1, and Canva / QR Passport services. */
export default function SchoolEcosystemGrid({
  mailDomain,
  isCanvaFree,
  serviceLogos = {},
}: SchoolEcosystemGridProps) {
  return (
    <section aria-labelledby="ecosystem-heading" className="space-y-4">
      <h3
        id="ecosystem-heading"
        className="text-sm font-semibold uppercase tracking-wider text-stone-600"
      >
        Serviços Digitais para Estudantes e Docentes
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <article className="bg-white border border-stone-200/90 rounded-2xl p-6 shadow-xs space-y-3">
          <ServiceBrandMark
            name="Google Workspace for Education"
            serviceKey="google_workspace"
            logoUrl={serviceLogos.google_workspace}
            size="md"
          />
          <h4 className="font-semibold tracking-tight text-stone-900 text-base">
            Google Workspace for Education
          </h4>
          <p className="text-xs text-stone-600 leading-relaxed">
            Contas institucionais{' '}
            <span className="font-mono text-stone-800">@{mailDomain}</span> com Gmail, Google
            Classroom, Drive, Documentos e Meet para toda a comunidade educativa.
          </p>
        </article>

        <article className="bg-white border border-stone-200/90 rounded-2xl p-6 shadow-xs space-y-3">
          <ServiceBrandMark
            name="Microsoft 365 Education (A1)"
            serviceKey="microsoft_365"
            logoUrl={serviceLogos.microsoft_365}
            size="md"
          />
          <h4 className="font-semibold tracking-tight text-stone-900 text-base">
            Microsoft 365 Education (A1)
          </h4>
          <p className="text-xs text-stone-600 leading-relaxed">
            Acesso web a Word, Excel, PowerPoint, OneDrive e Microsoft Teams com licenciamento
            académico oficial para docentes e alunos.
          </p>
        </article>

        <article className="bg-white border border-stone-200/90 rounded-2xl p-6 shadow-xs space-y-3">
          <ServiceBrandMark
            name={isCanvaFree ? 'Canva Educação' : 'GitHub Education'}
            serviceKey={isCanvaFree ? 'canva_education' : 'github_education'}
            logoUrl={isCanvaFree ? serviceLogos.canva_education : serviceLogos.github_education}
            size="md"
          />
          <h4 className="font-semibold tracking-tight text-stone-900 text-base">
            {isCanvaFree
              ? 'Canva Educação & Passaporte QR'
              : 'Passaporte Digital & Verificação Académica'}
          </h4>
          <p className="text-xs text-stone-600 leading-relaxed">
            {isCanvaFree
              ? 'Acesso gratuito ao Canva para Educação via login institucional, além de Cartão Académico verificável por QR Code.'
              : 'Cartão Académico Digital verificável por QR Code e elegibilidade institucional para GitHub Education, Figma e programas universitários.'}
          </p>
        </article>
      </div>
    </section>
  );
}
