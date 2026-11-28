'use client';

import React, { useState } from 'react';
import { Button, FormField, Input, Modal, Select } from '@/components/ui';
import { type AcademicUser, apiJson, type FeedbackState } from '../types';

interface SingleUserFormModalProps {
  open: boolean;
  schoolId: string;
  onClose: () => void;
  onFeedback: (fb: FeedbackState | null) => void;
  onCreated: () => Promise<void>;
}

/** Modal form allowing school secretaries to register a single student/teacher without CSV. */
export default function SingleUserFormModal({
  open,
  schoolId,
  onClose,
  onFeedback,
  onCreated,
}: SingleUserFormModalProps) {
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<'STUDENT' | 'TEACHER' | 'STAFF'>('STUDENT');
  const [biOrId, setBiOrId] = useState('');
  const [gradeClass, setGradeClass] = useState('10ª A');
  const [academicYear, setAcademicYear] = useState('2026/2027');
  const [phone, setPhone] = useState('');
  const [personalEmail, setPersonalEmail] = useState('');
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setFullName('');
    setRole('STUDENT');
    setBiOrId('');
    setGradeClass('10ª A');
    setAcademicYear('2026/2027');
    setPhone('');
    setPersonalEmail('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schoolId) return;
    setSaving(true);
    onFeedback(null);
    try {
      const created = await apiJson<AcademicUser>('/directory/users/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          school: schoolId,
          full_name: fullName.trim(),
          role,
          bi_or_student_id: biOrId.trim(),
          phone: phone.trim(),
          personal_email: personalEmail.trim() || null,
          grade_class: gradeClass.trim(),
          academic_year: academicYear.trim() || '2026/2027',
        }),
      });
      onFeedback({
        type: 'success',
        message: `${created.full_name} registado(a) com e-mail institucional ${created.institutional_email}.`,
      });
      resetForm();
      await onCreated();
      onClose();
    } catch (err: any) {
      onFeedback({ type: 'error', message: err.message || 'Erro ao adicionar utilizador.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!saving}
      size="md"
      eyebrow="Registo individual"
      title="Adicionar aluno ou docente"
      description="O endereço institucional e a matrícula anual são gerados automaticamente."
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <FormField id="single-user-name" label="Nome completo" required>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              required
              autoFocus
              invalid={invalid}
              aria-describedby={describedBy}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ex.: Ana Paula Manuel"
            />
          )}
        </FormField>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField id="single-user-role" label="Papel académico" required>
            {({ id, describedBy }) => (
              <Select
                id={id}
                aria-describedby={describedBy}
                value={role}
                onChange={(e) => {
                  const next = e.target.value as 'STUDENT' | 'TEACHER' | 'STAFF';
                  setRole(next);
                  if (next === 'TEACHER' && gradeClass === '10ª A') setGradeClass('Docência');
                  if (next === 'STAFF' && gradeClass === '10ª A') setGradeClass('Secretaria');
                }}
              >
                <option value="STUDENT">Estudante</option>
                <option value="TEACHER">Professor</option>
                <option value="STAFF">Administrativo</option>
              </Select>
            )}
          </FormField>

          <FormField id="single-user-bi" label="BI ou N.º Processo" required>
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                required
                mono
                invalid={invalid}
                aria-describedby={describedBy}
                value={biOrId}
                onChange={(e) => setBiOrId(e.target.value)}
                placeholder="004411223LA045"
              />
            )}
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField id="single-user-class" label="Turma / Área">
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                value={gradeClass}
                onChange={(e) => setGradeClass(e.target.value)}
                placeholder="10ª A"
              />
            )}
          </FormField>

          <FormField id="single-user-year" label="Ano lectivo">
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                placeholder="2026/2027"
              />
            )}
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField id="single-user-phone" label="Telefone / WhatsApp">
            {({ id, describedBy }) => (
              <Input
                id={id}
                type="tel"
                aria-describedby={describedBy}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+244 923 000 000"
              />
            )}
          </FormField>

          <FormField id="single-user-email" label="E-mail pessoal / encarregado">
            {({ id, describedBy }) => (
              <Input
                id={id}
                type="email"
                aria-describedby={describedBy}
                value={personalEmail}
                onChange={(e) => setPersonalEmail(e.target.value)}
                placeholder="encarregado@gmail.com"
              />
            )}
          </FormField>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2 border-t border-stone-200">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" loading={saving}>
            Guardar e Gerar E-mail
          </Button>
        </div>
      </form>
    </Modal>
  );
}
