'use client';

import React, { useEffect, useState } from 'react';
import { ArrowRight, ExternalLink, FileCheck2, Globe, Image as ImageIcon } from 'lucide-react';
import { Button, ButtonLink, Card, StatusBadge, TabPanel, Tabs, type TabOption } from '@/components/ui';
import { buildSchoolSiteHref } from '@/lib/siteUrls';
import { useIsLocalHost } from '@/lib/useIsLocalHost';
import { getSubTabFromUrl, resolveEffectiveHost, syncSubTabToUrl, type SectionKey } from '../navigation';
import type { FeedbackState, School } from '../types';
import AccreditationReadinessCard from './AccreditationReadinessCard';
import SchoolDocumentsPanel from './SchoolDocumentsPanel';
import SchoolLogoCard from './SchoolLogoCard';
import SchoolSiteContentCard from './SchoolSiteContentCard';

export type IdentitySubTab = 'logo' | 'site' | 'docs';

interface SchoolIdentityWorkspaceProps {
  activeSchool: School;
  onNavigate: (section: SectionKey) => void;
  onFeedback: (fb: FeedbackState | null) => void;
  onSchoolUpdated: () => void | Promise<void>;
}

const VALID_TABS: IdentitySubTab[] = ['logo', 'site', 'docs'];

/**
 * Dedicated workspace for institutional emblem upload, public website CMS,
 * and legal accreditation documents — separated cleanly from executive Overview.
 */
export default function SchoolIdentityWorkspace({
  activeSchool,
  onNavigate,
  onFeedback,
  onSchoolUpdated,
}: SchoolIdentityWorkspaceProps) {
  const [subTab, setSubTab] = useState<IdentitySubTab>('logo');
  const isLocalHostBrowser = useIsLocalHost();

  useEffect(() => {
    const requested = getSubTabFromUrl('tab');
    if (requested && VALID_TABS.includes(requested as IdentitySubTab)) {
      setSubTab(requested as IdentitySubTab);
    }
  }, []);

  const handleSelectTab = (next: IdentitySubTab) => {
    setSubTab(next);
    syncSubTabToUrl(next, 'tab');
  };

  const docsCount = activeSchool.documents_uploaded_count ?? (activeSchool.onboarding_documents?.length || 0);
  const effectiveHost = resolveEffectiveHost(activeSchool);
  const siteHref = effectiveHost ? buildSchoolSiteHref(effectiveHost, isLocalHostBrowser) : '';

  const tabItems: TabOption<IdentitySubTab>[] = [
    {
      id: 'logo',
      label: 'Logótipo & Cores',
      icon: <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'site',
      label: 'Site Público',
      icon: <Globe className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'docs',
      label: 'Documentos & Acreditação',
      badge: `${docsCount}/4`,
      icon: <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  ];

  return (
    <div className="space-y-5">
      <Card padding="sm" className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <StatusBadge tone={activeSchool.domain ? 'success' : 'neutral'} dot>
            {activeSchool.domain ? 'Domínio Próprio' : 'Pré-visualização SaaS'}
          </StatusBadge>
          {effectiveHost && (
            <span className="font-mono text-xs text-stone-700 truncate">{effectiveHost}</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {siteHref && (
            <ButtonLink
              href={siteHref}
              target="_blank"
              rel="noreferrer"
              variant="outline"
              size="sm"
              rightIcon={<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Ver Site Público
            </ButtonLink>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onNavigate('domains')}
            rightIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Gerir Domínio .edu.ao
          </Button>
        </div>
      </Card>

      <Tabs
        items={tabItems}
        value={subTab}
        onChange={handleSelectTab}
        ariaLabel="Subsecções de identidade, site público e documentos"
        idPrefix="school-identity"
        variant="pills"
      />

      <TabPanel idPrefix="school-identity" tabId="logo" active={subTab === 'logo'}>
        <SchoolLogoCard
          school={activeSchool}
          onFeedback={onFeedback}
          onSchoolUpdated={onSchoolUpdated}
        />
      </TabPanel>

      <TabPanel idPrefix="school-identity" tabId="site" active={subTab === 'site'}>
        <SchoolSiteContentCard
          school={activeSchool}
          onFeedback={onFeedback}
          onSchoolUpdated={onSchoolUpdated}
        />
      </TabPanel>

      <TabPanel idPrefix="school-identity" tabId="docs" active={subTab === 'docs'} className="space-y-5">
        <SchoolDocumentsPanel
          school={activeSchool}
          onFeedback={onFeedback}
          onDocumentsUpdated={onSchoolUpdated}
        />
        <AccreditationReadinessCard
          readiness={activeSchool.accreditation_readiness}
          schoolName={activeSchool.name}
        />
      </TabPanel>
    </div>
  );
}
