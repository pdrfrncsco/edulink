'use client';

import React, { useEffect, useState } from 'react';
import { AlertBanner, Button, Card, FormField, Input, StatusBadge } from '@/components/ui';
import { API_BASE, AuthUser, saveAuthSession } from '@/lib/auth';

interface AuthCardProps {
  mode: 'secretary' | 'academic';
  onAuthenticated: (user: AuthUser) => void;
  resetNextPath?: '/admin' | '/ops' | '/portal';
}

type AuthViewMode = 'login' | 'register' | 'forgot' | 'reset';

export default function AuthCard({ mode, onAuthenticated, resetNextPath }: AuthCardProps) {
  const [view, setView] = useState<AuthViewMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [biOrId, setBiOrId] = useState('');
  const [resetUid, setResetUid] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const uid = params.get('uid');
    const token = params.get('token');
    if (uid && token) {
      setResetUid(uid);
      setResetToken(token);
      setView('reset');
    }
  }, []);

  const switchView = (next: AuthViewMode) => {
    setError('');
    setSuccessMsg('');
    setView(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccessMsg('');

    try {
      if (view === 'forgot') {
        const nextPath = resetNextPath ?? (mode === 'secretary' ? '/admin' : '/portal');
        const res = await fetch(`${API_BASE}/auth/password-reset/request/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, next_path: nextPath }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.detail || 'Não foi possível enviar o pedido de reposição.');
        }
        setSuccessMsg(
          data.message ||
            'Se existir uma conta associada a este e-mail, enviámos as instruções de reposição.'
        );
        return;
      }

      if (view === 'reset') {
        if (password !== confirmPassword) {
          throw new Error('As palavras-passe introduzidas não coincidem.');
        }
        const res = await fetch(`${API_BASE}/auth/password-reset/confirm/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            uid: resetUid,
            token: resetToken,
            new_password: password,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          const msg =
            data.detail ||
            (typeof data === 'object' ? Object.values(data).flat().join(' ') : null) ||
            'Não foi possível atualizar a palavra-passe.';
          throw new Error(String(msg));
        }

        if (typeof window !== 'undefined') {
          const url = new URL(window.location.href);
          url.searchParams.delete('uid');
          url.searchParams.delete('token');
          window.history.replaceState({}, '', url.toString());
        }
        setPassword('');
        setConfirmPassword('');
        setResetUid('');
        setResetToken('');
        setSuccessMsg(data.message || 'Palavra-passe atualizada. Já pode iniciar sessão.');
        setView('login');
        return;
      }

      let endpoint = '/auth/login/';
      let body: Record<string, string> = { email, password };

      if (view === 'register') {
        if (mode === 'secretary') {
          endpoint = '/auth/register-secretary/';
          body = { full_name: fullName, email, password };
        } else {
          endpoint = '/auth/activate-academic/';
          body = { institutional_email: email, bi_or_student_id: biOrId, password };
        }
      }

      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg =
          data.detail ||
          (typeof data === 'object' ? Object.values(data).flat().join(' ') : null) ||
          'Falha na autenticação.';
        throw new Error(String(msg));
      }

      saveAuthSession(data);
      onAuthenticated(data.user);
    } catch (err: any) {
      setError(err.message || 'Não foi possível concluir a operação.');
    } finally {
      setLoading(false);
    }
  };

  const titleByView: Record<AuthViewMode, string> = {
    login: mode === 'secretary' ? 'Entrar na Secretaria Escolar' : 'Aceder ao Cartão Digital',
    register:
      mode === 'secretary' ? 'Criar Conta da Secretaria' : 'Ativar Conta Institucional (.edu.ao)',
    forgot: 'Recuperar Palavra-passe',
    reset: 'Definir Nova Palavra-passe',
  };

  const subtitleByView: Record<AuthViewMode, string> = {
    login:
      'Autentique-se com as suas credenciais para aceder aos dados isolados da sua instituição.',
    register:
      mode === 'secretary'
        ? 'Crie a conta do responsável pela escola para iniciar o onboarding .edu.ao.'
        : 'Informe o e-mail .edu.ao gerado pela escola e o seu BI/Processo para definir a palavra-passe.',
    forgot:
      mode === 'secretary'
        ? 'Introduza o e-mail da secretaria para receber o link de redefinição.'
        : 'Introduza o seu e-mail institucional (.edu.ao) ou e-mail pessoal associado à matrícula.',
    reset: 'Escolha uma nova palavra-passe segura com pelo menos 8 caracteres.',
  };

  return (
    <Card padding="lg" className="w-full max-w-md mx-auto space-y-6">
      <div className="space-y-1.5 border-b border-stone-100 pb-4">
        <StatusBadge tone="brand">
          {mode === 'secretary' ? 'Portal da Secretaria · Acesso Restrito' : 'Passaporte Académico · PWA'}
        </StatusBadge>
        <h1 className="font-heading text-xl font-bold tracking-tight text-stone-900">{titleByView[view]}</h1>
        <p className="text-xs text-stone-500">{subtitleByView[view]}</p>
      </div>

      {error && <AlertBanner tone="error">{error}</AlertBanner>}
      {successMsg && <AlertBanner tone="success">{successMsg}</AlertBanner>}

      <form onSubmit={handleSubmit} className="space-y-4">
        {view === 'register' && mode === 'secretary' && (
          <FormField id="auth-fullname" label="Nome Completo" required>
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                name="fullname"
                type="text"
                required
                invalid={invalid}
                aria-describedby={describedBy}
                autoComplete="name"
                enterKeyHint="next"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            )}
          </FormField>
        )}

        {view !== 'reset' && (
          <FormField
            id="auth-email"
            label={
              mode === 'academic'
                ? view === 'forgot'
                  ? 'E-mail Institucional ou Pessoal'
                  : 'E-mail Institucional (.edu.ao)'
                : 'E-mail'
            }
            required
          >
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                name="email"
                type="email"
                required
                invalid={invalid}
                aria-describedby={describedBy}
                autoComplete="username"
                spellCheck={false}
                enterKeyHint={view === 'forgot' ? 'done' : 'next'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            )}
          </FormField>
        )}

        {view === 'register' && mode === 'academic' && (
          <FormField id="auth-bi" label="N.º de BI ou Processo de Matrícula" required>
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                name="bi_or_student_id"
                type="text"
                required
                mono
                invalid={invalid}
                aria-describedby={describedBy}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="next"
                value={biOrId}
                onChange={(e) => setBiOrId(e.target.value)}
              />
            )}
          </FormField>
        )}

        {view !== 'forgot' && (
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label htmlFor="auth-password" className="block text-xs font-semibold uppercase text-stone-700">
                {view === 'reset' ? 'Nova Palavra-passe' : 'Palavra-passe'}{' '}
                <span aria-hidden="true" className="text-red-600">*</span>
              </label>
              <button
                type="button"
                aria-pressed={showPassword}
                onClick={() => setShowPassword((prev) => !prev)}
                className="inline-flex items-center min-h-[44px] px-2 -my-2 text-xs font-semibold text-teal-700 hover:text-teal-800"
              >
                {showPassword ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
            {(view === 'register' || view === 'reset') && (
              <p id="auth-password-hint" className="text-xs text-stone-500">
                Mínimo de 8 caracteres.
              </p>
            )}
            <Input
              id="auth-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={view === 'register' || view === 'reset' ? 8 : undefined}
              aria-describedby={
                view === 'register' || view === 'reset' ? 'auth-password-hint' : undefined
              }
              autoComplete={view === 'login' ? 'current-password' : 'new-password'}
              enterKeyHint={view === 'reset' ? 'next' : 'done'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        )}

        {view === 'reset' && (
          <FormField id="auth-password-confirm" label="Confirmar Nova Palavra-passe" required>
            {({ id, describedBy, invalid }) => (
              <Input
                id={id}
                name="confirm_password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                invalid={invalid}
                aria-describedby={describedBy}
                autoComplete="new-password"
                enterKeyHint="done"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            )}
          </FormField>
        )}

        <Button type="submit" size="lg" fullWidth loading={loading}>
          {loading
            ? 'A processar...'
            : view === 'login'
            ? 'Entrar'
            : view === 'forgot'
            ? 'Enviar Link de Recuperação'
            : view === 'reset'
            ? 'Guardar Nova Palavra-passe'
            : mode === 'secretary'
            ? 'Criar Conta da Secretaria'
            : 'Ativar Conta e Entrar'}
        </Button>
      </form>

      <div className="border-t border-stone-100 pt-3 text-center text-xs text-stone-600 space-y-1">
        {view === 'login' ? (
          <>
            <div>
              <button
                type="button"
                onClick={() => switchView('forgot')}
                className="inline-flex items-center justify-center min-h-[44px] px-3 font-semibold text-stone-600 hover:text-teal-700 hover:underline"
              >
                Esqueceu-se da palavra-passe?
              </button>
            </div>
            <div>
              <button
                type="button"
                onClick={() => switchView('register')}
                className="inline-flex items-center justify-center min-h-[44px] px-3 font-semibold text-teal-700 hover:underline"
              >
                {mode === 'secretary'
                  ? 'Primeira vez? Criar conta de Secretaria Escolar'
                  : 'Primeiro acesso? Ativar conta .edu.ao com o seu BI/Processo'}
              </button>
            </div>
          </>
        ) : (
          <button
            type="button"
            onClick={() => switchView('login')}
            className="inline-flex items-center justify-center min-h-[44px] px-3 font-semibold text-teal-700 hover:underline"
          >
            Voltar para Entrar
          </button>
        )}
      </div>
    </Card>
  );
}
