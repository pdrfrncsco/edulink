'use client';

import React, { useMemo, useState } from 'react';
import { AlertBanner, Button, ButtonLink, FormField, Input, Modal, Select } from '@/components/ui';
import { API_BASE } from '@/lib/auth';
import { slugifySchool } from '@/lib/formatters';
import { ADMIN_URL, PROVINCE_LIST, ROOT_DOMAIN, WHATSAPP_NUMBER } from './data';

interface DemoModalProps {
  open: boolean;
  initialSchool: string;
  onClose: () => void;
}

/** Accessible commercial demo request modal with backend lead persistence and WhatsApp handoff. */
export default function DemoModal({ open, initialSchool, onClose }: DemoModalProps) {
  const [demoDirector, setDemoDirector] = useState('');
  const [demoSchool, setDemoSchool] = useState(initialSchool);
  const [demoPhone, setDemoPhone] = useState('');
  const [demoProvince, setDemoProvince] = useState('Luanda');
  const [submitting, setSubmitting] = useState(false);
  const [leadSaved, setLeadSaved] = useState(false);
  const [demoSubmitted, setDemoSubmitted] = useState(false);

  React.useEffect(() => {
    if (open) {
      setDemoSchool(initialSchool);
      setLeadSaved(false);
      setDemoSubmitted(false);
    }
  }, [open, initialSchool]);

  const whatsappHref = useMemo(() => {
    const text = encodeURIComponent(
      `Bom dia equipa EduLink. Sou ${demoDirector || 'da direção'} de "${demoSchool || initialSchool}" (${demoProvince}). Gostaria de agendar uma demonstração do domínio .edu.ao, do site escolar e das contas Google e Microsoft para a nossa instituição. Contacto: ${demoPhone || 'a confirmar'}.`
    );
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${text}`;
  }, [demoDirector, demoSchool, demoPhone, demoProvince, initialSchool]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    let saved = false;
    try {
      const res = await fetch(`${API_BASE}/tenants/demo-leads/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          director_name: demoDirector.trim(),
          school_name: (demoSchool || initialSchool).trim(),
          phone: demoPhone.trim(),
          province: demoProvince,
          source: 'LANDING_MODAL',
        }),
      });
      saved = res.ok;
    } catch {
      saved = false;
    } finally {
      setLeadSaved(saved);
      setSubmitting(false);
      setDemoSubmitted(true);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Visita ou reunião online · Angola"
      title="Agende uma demonstração para a sua escola"
      size="md"
    >
      {!demoSubmitted ? (
        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField id="demo-director" label="O seu nome e cargo" required>
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                name="director"
                required
                autoFocus
                invalid={invalid}
                aria-describedby={describedBy}
                autoComplete="name"
                enterKeyHint="next"
                value={demoDirector}
                onChange={(e) => setDemoDirector(e.target.value)}
                placeholder="Ex.: António Manuel, Diretor Geral"
              />
            )}
          </FormField>

          <FormField id="demo-school" label="Nome do colégio ou instituição" required>
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                name="organization"
                required
                invalid={invalid}
                aria-describedby={describedBy}
                autoComplete="organization"
                enterKeyHint="next"
                value={demoSchool}
                onChange={(e) => setDemoSchool(e.target.value)}
                placeholder="Ex.: Colégio Esperança de Luanda"
              />
            )}
          </FormField>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField id="demo-phone" label="WhatsApp ou telefone" required>
              {({ id, describedBy, invalid }) => (
                <Input
                  id={id}
                  name="tel"
                  type="tel"
                  required
                  invalid={invalid}
                  aria-describedby={describedBy}
                  autoComplete="tel"
                  enterKeyHint="done"
                  value={demoPhone}
                  onChange={(e) => setDemoPhone(e.target.value)}
                  placeholder="+244 923 000 000"
                />
              )}
            </FormField>

            <FormField id="demo-province" label="Província">
              {({ id, describedBy, invalid }) => (
                <Select
                  id={id}
                  name="province"
                  invalid={invalid}
                  aria-describedby={describedBy}
                  value={demoProvince}
                  onChange={(e) => setDemoProvince(e.target.value)}
                >
                  {PROVINCE_LIST.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
          </div>

          <Button type="submit" size="lg" fullWidth loading={submitting}>
            {submitting ? 'A registar pedido...' : 'Continuar para agendamento'}
          </Button>
        </form>
      ) : (
        <div className="space-y-4">
          <AlertBanner
            tone="success"
            title={leadSaved ? 'Pedido registado na EduLink' : 'Pedido pronto para enviar'}
          >
            <p>
              Instituição: <strong>{demoSchool}</strong> ({demoProvince})
            </p>
            <p>
              Endereço de teste sugerido:{' '}
              <strong className="font-mono">
                {slugifySchool(demoSchool, 'sua-escola')}.{ROOT_DOMAIN}
              </strong>
            </p>
          </AlertBanner>
          <div className="space-y-2">
            <ButtonLink
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              size="lg"
              fullWidth
              className="bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
            >
              Enviar pedido por WhatsApp
            </ButtonLink>
            <ButtonLink
              href={ADMIN_URL}
              variant="secondary"
              size="lg"
              fullWidth
              className="text-xs font-semibold"
            >
              Abrir conta da secretaria
            </ButtonLink>
          </div>
        </div>
      )}
    </Modal>
  );
}
