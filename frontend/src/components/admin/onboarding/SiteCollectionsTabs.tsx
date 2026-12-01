'use client';

import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button, FormField, Input, Select, TabPanel, Tabs, Textarea } from '@/components/ui';
import type {
  SchoolCalendarItem,
  SchoolNoticeItem,
  SchoolProgramItem,
} from '../types';

type SiteContentTab = 'notices' | 'calendar' | 'programs';

interface SiteCollectionsTabsProps {
  schoolId: string;
  notices: SchoolNoticeItem[];
  calendar: SchoolCalendarItem[];
  programs: SchoolProgramItem[];
  onChangeNotices: (items: SchoolNoticeItem[]) => void;
  onChangeCalendar: (items: SchoolCalendarItem[]) => void;
  onChangePrograms: (items: SchoolProgramItem[]) => void;
}

function updateItemAt<T>(items: T[], idx: number, patch: Partial<T>): T[] {
  const next = [...items];
  next[idx] = { ...next[idx], ...patch };
  return next;
}

/**
 * Tabbed collection editor for a school's public notices, enrollment calendar phases,
 * and academic program offerings published on `/sites/[domain]`.
 */
export default function SiteCollectionsTabs({
  schoolId,
  notices,
  calendar,
  programs,
  onChangeNotices,
  onChangeCalendar,
  onChangePrograms,
}: SiteCollectionsTabsProps) {
  const [activeTab, setActiveTab] = useState<SiteContentTab>('notices');

  return (
    <div className="space-y-4">
      <Tabs
        idPrefix={`site-cms-${schoolId}`}
        ariaLabel="Secções editáveis do portal público"
        variant="pills"
        value={activeTab}
        onChange={setActiveTab}
        items={[
          { id: 'notices', label: 'Avisos Públicos', badge: notices.length },
          { id: 'calendar', label: 'Calendário de Matrículas', badge: calendar.length },
          { id: 'programs', label: 'Oferta Formativa', badge: programs.length },
        ]}
      />

      <TabPanel idPrefix={`site-cms-${schoolId}`} tabId="notices" active={activeTab === 'notices'}>
        <div className="space-y-3">
          {notices.map((item, idx) => (
            <div key={`notice-${idx}`} className="rounded-xl border border-stone-200 bg-stone-50 p-3 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <FormField id={`notice-title-${idx}`} label="Título do Aviso" className="sm:col-span-2" required>
                  {({ id }) => (
                    <Input
                      id={id}
                      value={item.title}
                      onChange={(e) =>
                        onChangeNotices(updateItemAt(notices, idx, { title: e.target.value }))
                      }
                      placeholder="Ex.: Reunião Geral de Encarregados"
                    />
                  )}
                </FormField>
                <FormField id={`notice-cat-${idx}`} label="Categoria">
                  {({ id }) => (
                    <Select
                      id={id}
                      value={item.category || 'AVISO'}
                      onChange={(e) =>
                        onChangeNotices(
                          updateItemAt(notices, idx, {
                            category: e.target.value as SchoolNoticeItem['category'],
                          })
                        )
                      }
                    >
                      <option value="AVISO">Aviso</option>
                      <option value="EVENTO">Evento</option>
                      <option value="URGENTE">Urgente</option>
                    </Select>
                  )}
                </FormField>
                <FormField id={`notice-date-${idx}`} label="Data">
                  {({ id }) => (
                    <Input
                      id={id}
                      type="date"
                      value={item.published_at || ''}
                      onChange={(e) =>
                        onChangeNotices(updateItemAt(notices, idx, { published_at: e.target.value }))
                      }
                    />
                  )}
                </FormField>
              </div>
              <div className="flex flex-col sm:flex-row gap-2 items-end">
                <FormField id={`notice-body-${idx}`} label="Mensagem" className="flex-1 w-full">
                  {({ id }) => (
                    <Textarea
                      id={id}
                      rows={2}
                      value={item.body}
                      onChange={(e) =>
                        onChangeNotices(updateItemAt(notices, idx, { body: e.target.value }))
                      }
                      placeholder="Detalhes, horário ou local do comunicado..."
                    />
                  )}
                </FormField>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-11 text-red-700"
                  aria-label={`Remover aviso ${item.title || idx + 1}`}
                  onClick={() => onChangeNotices(notices.filter((_, i) => i !== idx))}
                  leftIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                >
                  Remover
                </Button>
              </div>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11"
            disabled={notices.length >= 12}
            onClick={() =>
              onChangeNotices([
                ...notices,
                { title: '', body: '', published_at: '', category: 'AVISO' },
              ])
            }
            leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
          >
            Adicionar Aviso Público
          </Button>
        </div>
      </TabPanel>

      <TabPanel idPrefix={`site-cms-${schoolId}`} tabId="calendar" active={activeTab === 'calendar'}>
        <div className="space-y-3">
          {calendar.map((item, idx) => (
            <div key={`cal-${idx}`} className="rounded-xl border border-stone-200 bg-stone-50 p-3 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <FormField id={`cal-phase-${idx}`} label="Fase / Etapa" required>
                  {({ id }) => (
                    <Input
                      id={id}
                      value={item.phase}
                      onChange={(e) =>
                        onChangeCalendar(updateItemAt(calendar, idx, { phase: e.target.value }))
                      }
                      placeholder="Ex.: Novas Inscrições"
                    />
                  )}
                </FormField>
                <FormField id={`cal-period-${idx}`} label="Período">
                  {({ id }) => (
                    <Input
                      id={id}
                      value={item.period}
                      onChange={(e) =>
                        onChangeCalendar(updateItemAt(calendar, idx, { period: e.target.value }))
                      }
                      placeholder="Ex.: 15 Jan a 20 Fev"
                    />
                  )}
                </FormField>
                <FormField id={`cal-audience-${idx}`} label="Público-Alvo">
                  {({ id }) => (
                    <Input
                      id={id}
                      value={item.audience || ''}
                      onChange={(e) =>
                        onChangeCalendar(updateItemAt(calendar, idx, { audience: e.target.value }))
                      }
                      placeholder="Ex.: Ensino Secundário (10ª–12ª)"
                    />
                  )}
                </FormField>
              </div>
              <div className="flex flex-col sm:flex-row gap-2 items-end">
                <FormField id={`cal-notes-${idx}`} label="Observações / Documentos" className="flex-1 w-full">
                  {({ id }) => (
                    <Input
                      id={id}
                      value={item.notes || ''}
                      onChange={(e) =>
                        onChangeCalendar(updateItemAt(calendar, idx, { notes: e.target.value }))
                      }
                      placeholder="Ex.: Certificado de habilitações, BI e 2 fotos tipo passe"
                    />
                  )}
                </FormField>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-11 text-red-700"
                  aria-label={`Remover etapa ${item.phase || idx + 1}`}
                  onClick={() => onChangeCalendar(calendar.filter((_, i) => i !== idx))}
                  leftIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                >
                  Remover
                </Button>
              </div>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11"
            disabled={calendar.length >= 12}
            onClick={() =>
              onChangeCalendar([...calendar, { phase: '', period: '', audience: '', notes: '' }])
            }
            leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
          >
            Adicionar Fase ao Calendário
          </Button>
        </div>
      </TabPanel>

      <TabPanel idPrefix={`site-cms-${schoolId}`} tabId="programs" active={activeTab === 'programs'}>
        <div className="space-y-3">
          {programs.map((item, idx) => (
            <div key={`prog-${idx}`} className="rounded-xl border border-stone-200 bg-stone-50 p-3 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <FormField id={`prog-name-${idx}`} label="Curso / Ciclo" required>
                  {({ id }) => (
                    <Input
                      id={id}
                      value={item.name}
                      onChange={(e) =>
                        onChangePrograms(updateItemAt(programs, idx, { name: e.target.value }))
                      }
                      placeholder="Ex.: Informática de Gestão"
                    />
                  )}
                </FormField>
                <FormField id={`prog-level-${idx}`} label="Nível / Classe">
                  {({ id }) => (
                    <Input
                      id={id}
                      value={item.level}
                      onChange={(e) =>
                        onChangePrograms(updateItemAt(programs, idx, { level: e.target.value }))
                      }
                      placeholder="Ex.: Ensino Técnico (10ª–13ª)"
                    />
                  )}
                </FormField>
                <FormField id={`prog-shift-${idx}`} label="Turnos">
                  {({ id }) => (
                    <Input
                      id={id}
                      value={item.shift || ''}
                      onChange={(e) =>
                        onChangePrograms(updateItemAt(programs, idx, { shift: e.target.value }))
                      }
                      placeholder="Ex.: Manhã e Tarde"
                    />
                  )}
                </FormField>
              </div>
              <div className="flex flex-col sm:flex-row gap-2 items-end">
                <FormField id={`prog-desc-${idx}`} label="Descrição Curta" className="flex-1 w-full">
                  {({ id }) => (
                    <Input
                      id={id}
                      value={item.description || ''}
                      onChange={(e) =>
                        onChangePrograms(updateItemAt(programs, idx, { description: e.target.value }))
                      }
                      placeholder="Saídas profissionais ou foco pedagógico..."
                    />
                  )}
                </FormField>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-11 text-red-700"
                  aria-label={`Remover curso ${item.name || idx + 1}`}
                  onClick={() => onChangePrograms(programs.filter((_, i) => i !== idx))}
                  leftIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                >
                  Remover
                </Button>
              </div>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11"
            disabled={programs.length >= 20}
            onClick={() =>
              onChangePrograms([...programs, { name: '', level: '', shift: '', description: '' }])
            }
            leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
          >
            Adicionar Curso / Oferta
          </Button>
        </div>
      </TabPanel>
    </div>
  );
}
