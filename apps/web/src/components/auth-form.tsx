'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';

type AuthFormProps = {
  mode: 'login' | 'register';
};

export function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [city, setCity] = useState('');
  const [role, setRole] = useState<'USER' | 'ORGANISER'>('USER');
  const [organisationName, setOrganisationName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isRegister = mode === 'register';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const payload = isRegister
        ? {
            email,
            password,
            displayName,
            ...(city.trim() ? { city: city.trim() } : {}),
            role,
            ...(role === 'ORGANISER'
              ? { organisationName: organisationName.trim() }
              : {}),
          }
        : { email, password };

      const response = await fetch(
        isRegister ? '/api/auth/register' : '/api/auth/login',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );
      const body = (await response.json()) as {
        error?: { message?: string };
      };

      if (!response.ok) {
        setError(body.error?.message || 'Unable to complete request.');
        return;
      }

      const nextPath = searchParams.get('next');
      const safeNext =
        nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//')
          ? nextPath
          : '/account';
      router.push(safeNext);
      router.refresh();
    } catch {
      setError('Unable to reach the server. Check that services are running.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="auth-card" onSubmit={handleSubmit} noValidate>
      <div className="auth-fields">
        {isRegister && (
          <>
            <label>
              <span>Full name</span>
              <input
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Asha Sharma"
                autoComplete="name"
              />
            </label>
            <label>
              <span>Account role</span>
              <select
                value={role}
                onChange={(e) =>
                  setRole(e.target.value as 'USER' | 'ORGANISER')
                }
              >
                <option value="USER">Community Member (discover food)</option>
                <option value="ORGANISER">
                  Organiser (publish Bhandara / Langar)
                </option>
              </select>
            </label>
            {role === 'ORGANISER' && (
              <label>
                <span>Organisation / Kitchen name</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={160}
                  value={organisationName}
                  onChange={(e) => setOrganisationName(e.target.value)}
                  placeholder="Seva Rasoi Trust"
                />
              </label>
            )}
            <label>
              <span>City (optional)</span>
              <input
                type="text"
                maxLength={100}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="New Delhi"
                autoComplete="address-level2"
              />
            </label>
          </>
        )}

        <label>
          <span>Email address</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
          />
        </label>

        <label>
          <span>Password</span>
          <input
            type="password"
            required
            minLength={isRegister ? 8 : 1}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={isRegister ? 'At least 8 characters' : 'Your password'}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
          />
        </label>
      </div>

      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="primary auth-submit" disabled={submitting}>
        {submitting
          ? 'Please wait…'
          : isRegister
            ? 'Create account'
            : 'Sign in'}
      </button>

      <p className="auth-switch">
        {isRegister ? (
          <>
            Already have an account? <Link href="/login">Sign in</Link>
          </>
        ) : (
          <>
            New to AnnaConnect? <Link href="/register">Create an account</Link>
          </>
        )}
      </p>
    </form>
  );
}
