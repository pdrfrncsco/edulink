'use client';

import React, { useMemo, useState } from 'react';
import { BookOpen, CalendarDays, Megaphone } from 'lucide-react';
import { StatusBadge, TabPanel, Tabs, type TabOption } from '@/components/ui';
import type { PublicSchoolData } from '@/lib/siteServerContext';

interface SchoolCommunitySectionProps {
  school: PublicSchoolData;
  brandColor: string;
}

type CommunityTab = 'notices' | 'calendar' | 'programs';

const NOTICE_BADGE: Record<string, { label: string; tone: 'warning' | 'info' | 'error' }> = {
  AVISO: { label: 'Aviso', tone: 'warning' },
  EVENTO: { label: 'Evento', tone: 'info' },
  URGENTE: { label: 'Urgente', tone: 'error' },
};

/**
 * Renders live family-facing institutional content using progressive horizontal tabs
 * (`Avisos`, `Calendário de Matrículas`, `Oferta Formativa`) so mobile pages remain scannable.
 */
export default function SchoolCommunitySection({
  school,
  brandColor,
}: SchoolCommunitySectionProps) {
  const notices = school.public_notices || [];
  const calendar = school.enrollment_calendar || [];
  const programs = school.academic_programs || [];

  const availableTabs = useMemo<TabOption<CommunityTab>[]>(() => {
    const items: TabOption<CommunityTab>[] = [];
    if (notices.length > 0) {
      items.push({
        id: 'notices',
        label: 'Avisos & Comunicados',
        badge: notices.length,
        icon: <Megaphone className="h-3.5 w-3.5" style={{ color: brandColor }} aria-hidden="true" />,
      });
    }
    if (calendar.length > 0) {
      items.push({
        id: 'calendar',
        label: 'Calendário de Matrículas',
        badge: calendar.length,
        icon: <CalendarDays className="h-3.5 w-3.5" style={{ color: brandColor }} aria-hidden="true" />,
      });
    }
    if (programs.length > 0) {
      items.push({
        id: 'programs',
        label: 'Oferta Formativa',
        badge: programs.length,
        icon: <BookOpen className="h-3.5 w-3.5" style={{ color: brandColor }} aria-hidden="true" />,
      });
    }
    return items;
  }, [notices.length, calendar.length, programs.length, brandColor]);

  const [selectedTab, setSelectedTab] = useState<CommunityTab>(availableTabs[0]?.id || 'notices');
  const activeTab = availableTabs.some((t) => t.id === selectedTab)
    ? selectedTab
    : (availableTabs[0]?.id || 'notices');

  if (availableTabs.length === 0) {
    return null;
  }

  return (
    <section aria-label="Comunidade e Informação Académica" className="space-y-4">
      {availableTabs.length > 1 && (
        <Tabs
          items={availableTabs}
          value={activeTab}
          onChange={setSelectedTab}
          ariaLabel="Secções informativas da instituição"
          idPrefix="school-community"
          variant="underline"
        />
      )}

      {notices.length > 0 && (
        <TabPanel idPrefix="school-community" tabId="notices" active={activeTab === 'notices'} className="space-y-3">
          {availableTabs.length === 1 && (
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4" style={{ color: brandColor }} aria-hidden="true" />
              <h3 className="text-sm font-bold uppercase tracking-wider text-stone-700">
                Avisos e Comunicados às Famílias
              </h3>
            </div>
          )}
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
        </TabPanel>
      )}

      {calendar.length > 0 && (
        <TabPanel idPrefix="school-community" tabId="calendar" active={activeTab === 'calendar'} className="space-y-3">
          {availableTabs.length === 1 && (
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4" style={{ color: brandColor }} aria-hidden="true" />
              <h3 className="text-sm font-bold uppercase tracking-wider text-stone-700">
                Calendário de Matrículas &amp; Inscrições
              </h3>
            </div>
          )}
          <ul className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {calendar.map((entry, idx) => (
              <li
                key={`pub-cal-${idx}`}
                className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-xs space-y-2"
              >
                {entry.period && (
                  <span className="inline-block text-[11px] tabular-nums font-semibold px-2.5 py-1 rounded-full bg-stone-100 text-stone-800 border border-stone-200">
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
        </TabPanel>
      )}

      {programs.length > 0 && (
        <TabPanel idPrefix="school-community" tabId="programs" active={activeTab === 'programs'} className="space-y-3">
          {availableTabs.length === 1 && (
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4" style={{ color: brandColor }} aria-hidden="true" />
              <h3 className="text-sm font-bold uppercase tracking-wider text-stone-700">
                Oferta Formativa
              </h3>
            </div>
          )}
          <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {programs.map((program, idx) => (
              <li
                key={`pub-prog-${idx}`}
                className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-xs space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {program.level && <StatusBadge tone="brand">{program.level}</StatusBadge>}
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
        </TabPanel>
      )}
    </section>
  );
}
