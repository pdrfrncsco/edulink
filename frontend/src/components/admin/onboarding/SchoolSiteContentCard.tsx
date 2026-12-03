'use client';

import React, { useEffect, useState } from 'react';
import { ExternalLink, Globe, Save } from 'lucide-react';
import { Button, ButtonLink, Card, FormField, Input, Textarea } from '@/components/ui';
import { buildSchoolSiteHref } from '@/lib/siteUrls';
import { useIsLocalHost } from '@/lib/useIsLocalHost';
import {
  apiJson,
  type FeedbackState,
  type School,
  type SchoolCalendarItem,
  type SchoolNoticeItem,
  type SchoolProgramItem,
} from '../types';
import SiteCollectionsTabs from './SiteCollectionsTabs';

interface SchoolSiteContentCardProps {
  school: School;
  onFeedback: (fb: FeedbackState | null) => void;
  onSchoolUpdated: () => void | Promise<void>;
}

/**
 * Editable public site content manager allowing school secretariats to publish notices,
 * enrollment calendar dates, and academic programs to `/sites/[domain]`.
 */
export default function SchoolSiteContentCard({
  school,
  onFeedback,
  onSchoolUpdated,
}: SchoolSiteContentCardProps) {
  const isLocalHostBrowser = useIsLocalHost();
  const [aboutText, setAboutText] = useState(school.about_text || '');
  const [phone, setPhone] = useState(school.phone || '');
  const [address, setAddress] = useState(school.address || '');
  const [primaryColor, setPrimaryColor] = useState(school.primary_color || '#0F766E');
  const [notices, setNotices] = useState<SchoolNoticeItem[]>(school.public_notices || []);
  const [calendar, setCalendar] = useState<SchoolCalendarItem[]>(school.enrollment_calendar || []);
  const [programs, setPrograms] = useState<SchoolProgramItem[]>(school.academic_programs || []);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setAboutText(school.about_text || '');
    setPhone(school.phone || '');
    setAddress(school.address || '');
    setPrimaryColor(school.primary_color || '#0F766E');
    setNotices(school.public_notices || []);
    setCalendar(school.enrollment_calendar || []);
    setPrograms(school.academic_programs || []);
  }, [school]);

  const effectiveHost =
    school.domain || school.effective_site_host || `${school.preview_slug || 'escola'}.edulink.ao`;
  const siteHref = buildSchoolSiteHref(effectiveHost, isLocalHostBrowser);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    onFeedback(null);

    try {
      await apiJson<School>(`/tenants/schools/${school.id}/`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          about_text: aboutText.trim(),
          phone: phone.trim(),
          address: address.trim(),
          primary_color: primaryColor,
          public_notices: notices.filter((n) => n.title.trim()),
          enrollment_calendar: calendar.filter((c) => c.phase.trim()),
          academic_programs: programs.filter((p) => p.name.trim()),
        }),
      });
      onFeedback({
        type: 'success',
        message: `Conteúdo público de ${school.name} publicado em ${effectiveHost}.`,
      });
      await onSchoolUpdated();
    } catch (err: any) {
      onFeedback({
        type: 'error',
        message: err.message || 'Não foi possível guardar o conteúdo do site escolar.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card padding="md" className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <h2 className="text-sm font-bold text-stone-900">
              Conteúdo Público do Portal Escolar ({effectiveHost})
            </h2>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            Publique avisos às famílias, datas de matrículas e oferta formativa diretamente no site
            oficial da instituição.
          </p>
        </div>

        <ButtonLink
          href={siteHref}
          target="_blank"
          rel="noopener noreferrer"
          variant="outline"
          size="sm"
          className="min-h-11"
        >
          <ExternalLink className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
          Abrir Site Público
        </ButtonLink>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <FormField id={`site-phone-${school.id}`} label="Telefone da Secretaria">
            {({ id, describedBy }) => (
              <Input
                id={id}
                type="tel"
                autoComplete="tel"
                aria-describedby={describedBy}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+244 923 000 000"
              />
            )}
          </FormField>

          <FormField id={`site-address-${school.id}`} label="Morada Pública">
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Rua / Urbanização, Município"
              />
            )}
          </FormField>

          <FormField id={`site-color-${school.id}`} label="Cor Institucional (Hex)">
            {({ id, describedBy }) => (
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Selecionar cor institucional"
                  value={/^#[0-9a-fA-F]{6}$/.test(primaryColor) ? primaryColor : '#0F766E'}
                  onChange={(e) => setPrimaryColor(e.target.value.toUpperCase())}
                  className="h-11 w-12 rounded-lg border border-stone-300 bg-white p-1 cursor-pointer shrink-0"
                />
                <Input
                  id={id}
                  mono
                  aria-describedby={describedBy}
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  placeholder="#0F766E"
                />
              </div>
            )}
          </FormField>
        </div>

        <FormField id={`site-about-${school.id}`} label="Texto de Apresentação Institucional">
          {({ id, describedBy }) => (
            <Textarea
              id={id}
              rows={2}
              aria-describedby={describedBy}
              value={aboutText}
              onChange={(e) => setAboutText(e.target.value)}
              placeholder="Descreva a missão, história e diferenciais académicos da instituição..."
            />
          )}
        </FormField>

        <SiteCollectionsTabs
          schoolId={school.id}
          notices={notices}
          calendar={calendar}
          programs={programs}
          onChangeNotices={setNotices}
          onChangeCalendar={setCalendar}
          onChangePrograms={setPrograms}
        />

        <div className="flex justify-end pt-2 border-t border-stone-100">
          <Button
            type="submit"
            loading={saving}
            className="min-h-11"
            leftIcon={<Save className="h-4 w-4" aria-hidden="true" />}
          >
            Guardar Conteúdo do Site
          </Button>
        </div>
      </form>
    </Card>
  );
}
