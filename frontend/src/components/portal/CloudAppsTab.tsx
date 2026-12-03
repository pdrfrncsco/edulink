'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Globe, Layers } from 'lucide-react';
import { TabPanel, Tabs, type TabOption } from '@/components/ui';
import { API_BASE } from '@/lib/auth';
import type { PublicShowcasePartner } from '@/components/admin/types';
import CloudAppList from './apps/CloudAppList';
import GlobalPerksList from './apps/GlobalPerksList';
import InstitutionalEmailCard from './apps/InstitutionalEmailCard';
import {
  buildCloudApps,
  buildGlobalPerks,
  getPersonaContextMeta,
  isPreviewDemoDomain,
} from './cloudAppsCatalog';
import type { PassportData } from './types';

interface CloudAppsTabProps {
  passport: PassportData;
  isTeacher?: boolean;
  isSuspended: boolean;
  isOffline?: boolean;
  isTokenExpired?: boolean;
  onSync?: () => void;
}

type AppsSubTab = 'school_apps' | 'global_perks';

/**
 * Institutional cloud apps & global perks panel tailored for:
 * Student vs. Teacher and MED (K-12) vs. MESCTI (Higher Ed), with tabbed disclosure at 360px.
 */
export default function CloudAppsTab({
  passport,
  isTeacher: isTeacherProp,
  isSuspended,
  isOffline = false,
  isTokenExpired = false,
  onSync,
}: CloudAppsTabProps) {
  const isTeacher = isTeacherProp ?? passport.role === 'TEACHER';
  const isHigherEd = passport.institutionType === 'MESCTI_HIGHER_ED';
  const isCanvaFreeK12 = !isHigherEd;
  const isDemoDomain = isPreviewDemoDomain(passport.schoolDomain);
  const domainSuffix = passport.schoolDomain.split('.').slice(-2).join('.');
  const [showcaseLogos, setShowcaseLogos] = useState<Record<string, string | null>>({});
  const [appsSubTab, setAppsSubTab] = useState<AppsSubTab>('school_apps');

  useEffect(() => {
    if (isOffline) return;
    let cancelled = false;
    fetch(`${API_BASE}/benefits/public-showcase/`)
      .then((res) => (res.ok ? res.json() : []))
      .then((items: PublicShowcasePartner[]) => {
        if (cancelled || !Array.isArray(items)) return;
        const map: Record<string, string | null> = {};
        for (const item of items) {
          if (item.service_key && item.logo_url) {
            map[item.service_key] = item.logo_url;
          }
        }
        setShowcaseLogos(map);
      })
      .catch(() => {
        // Offline / cache fallback silently preserves local SVG icons.
      });
    return () => {
      cancelled = true;
    };
  }, [isOffline]);

  const personaMeta = useMemo(
    () => getPersonaContextMeta(isTeacher, isHigherEd),
    [isTeacher, isHigherEd]
  );

  const cloudApps = useMemo(
    () => buildCloudApps(passport, isTeacher, isCanvaFreeK12, showcaseLogos),
    [passport, isTeacher, isCanvaFreeK12, showcaseLogos]
  );

  const globalPerks = useMemo(
    () => buildGlobalPerks(isTeacher, passport.institutionType, showcaseLogos),
    [isTeacher, passport.institutionType, showcaseLogos]
  );

  const tabItems: TabOption<AppsSubTab>[] = [
    {
      id: 'school_apps',
      label: 'Contas da Escola',
      badge: cloudApps.length,
      icon: <Layers className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    {
      id: 'global_perks',
      label: 'Benefícios Globais',
      badge: globalPerks.length,
      icon: <Globe className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  ];

  return (
    <div className="space-y-4">
      <InstitutionalEmailCard
        institutionalEmail={passport.institutionalEmail}
        schoolName={passport.schoolName}
        personaMeta={personaMeta}
        isSuspended={isSuspended}
        isOffline={isOffline}
        isTokenExpired={isTokenExpired}
        isDemoDomain={isDemoDomain}
        onSync={onSync}
      />

      <Tabs
        items={tabItems}
        value={appsSubTab}
        onChange={setAppsSubTab}
        ariaLabel="Alternar entre aplicações da escola e benefícios académicos globais"
        idPrefix="portal-apps"
        variant="pills"
        className="w-full"
      />

      <TabPanel idPrefix="portal-apps" tabId="school_apps" active={appsSubTab === 'school_apps'}>
        <CloudAppList
          title={personaMeta.appsSectionTitle}
          apps={cloudApps}
          isSuspended={isSuspended}
          isOffline={isOffline}
          isDemoDomain={isDemoDomain}
        />
      </TabPanel>

      <TabPanel idPrefix="portal-apps" tabId="global_perks" active={appsSubTab === 'global_perks'}>
        <GlobalPerksList
          title={personaMeta.perksSectionTitle}
          domainSuffix={domainSuffix}
          perks={globalPerks}
          isSuspended={isSuspended}
          isOffline={isOffline}
          isDemoDomain={isDemoDomain}
        />
      </TabPanel>
    </div>
  );
}
