import React from 'react';
import { BookOpen, CalendarDays, Megaphone } from 'lucide-react';
import { StatusBadge } from '@/components/ui';
import type { PublicSchoolData } from '@/lib/siteServerContext';

interface SchoolCommunitySectionProps {
  school: PublicSchoolData;
  brandColor: string;
}

const NOTICE_BADGE: Record<string, { label: string; tone: 'warning' | 'info' | 'error' }> = {
  AVISO: { label: 'Aviso', tone: 'warning' },
  EVENTO: { label: 'Evento', tone: 'info' },
  URGENTE: { label: 'Urgente', tone: 'error' },
};

/**
 * Renders live family-facing institutional content: public notices, enrollment calendar,
 * and academic programs published by the school secretariat in `/admin`.
 */
export default function SchoolCommunitySection({
  school,
  brandColor,
}: SchoolCommunitySectionProps) {
  const notices = school.public_notices || [];
  const calendar = school.enrollment_calendar || [];
  const programs = school.academic_programs || [];

  if (notices.length === 0 && calendar.length === 0 && programs.length === 0) {
    return null;
  }

  return (
    <div className="space-y-8">
      {notices.length > 0 && (
        <section aria-labelledby="school-notices-heading" className="space-y-4">
          <div className="flex items-center gap-2">
            <Megaphone className="h-4 w-4" style={{ color: brandColor }} aria-hidden="true" />
            <h3
              id="school-notices-heading"
              className="text-sm font-bold uppercase tracking-wider text-stone-700"
            >
              Avisos e Comunicados às Famílias
            </h3>
          </div>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {notices.map((notice, idx) => {
              const badgeMeta = NOTICE_BADGE[notice.category || 'AVISO'] || NOTICE_BADGE.AVISO;
              return (
                <li
                  key={`pub-notice-${idx}`}
                  className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-xs space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge tone={badgeMeta.tone}>{badgeMeta.label}</StatusBadge>
                    {notice.published_at && (
                      <time
                        dateTime={notice.published_at}
                        className="text-[11px] tabular-nums text-stone-500"
                      >
                        {notice.published_at}
                      </time>
                    )}
                  </div>
                  <h4 className="font-bold text-stone-900 text-base">{notice.title}</h4>
                  {notice.body && (
                    <p className="text-xs text-stone-600 leading-relaxed whitespace-pre-line">
                      {notice.body}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {calendar.length > 0 && (
        <section aria-labelledby="school-calendar-heading" className="space-y-4">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4" style={{ color: brandColor }} aria-hidden="true" />
            <h3
              id="school-calendar-heading"
              className="text-sm font-bold uppercase tracking-wider text-stone-700"
            >
              Calendário de Matrículas &amp; Inscrições
            </h3>
          </div>
          <ul className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {calendar.map((entry, idx) => (
              <li
                key={`pub-cal-${idx}`}
                className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-xs space-y-2"
              >
                {entry.period && (
                  <span
                    className="inline-block text-[11px] tabular-nums font-semibold px-2.5 py-1 rounded-full bg-stone-100 text-stone-800 border border-stone-200"
                  >
                    {entry.period}
                  </span>
                )}
                <h4 className="font-bold text-stone-900 text-sm">{entry.phase}</h4>
                {entry.audience && (
                  <p className="text-xs font-medium text-teal-800">{entry.audience}</p>
                )}
                {entry.notes && (
                  <p className="text-xs text-stone-600 leading-relaxed">{entry.notes}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {programs.length > 0 && (
        <section aria-labelledby="school-programs-heading" className="space-y-4">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4" style={{ color: brandColor }} aria-hidden="true" />
            <h3
              id="school-programs-heading"
              className="text-sm font-bold uppercase tracking-wider text-stone-700"
            >
              Oferta Formativa
            </h3>
          </div>
          <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {programs.map((program, idx) => (
              <li
                key={`pub-prog-${idx}`}
                className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-xs space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {program.level && (
                    <StatusBadge tone="brand">{program.level}</StatusBadge>
                  )}
                  {program.shift && (
                    <span className="text-[11px] text-stone-500 font-medium">{program.shift}</span>
                  )}
                </div>
                <h4 className="font-bold text-stone-900 text-base">{program.name}</h4>
                {program.description && (
                  <p className="text-xs text-stone-600 leading-relaxed">{program.description}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
