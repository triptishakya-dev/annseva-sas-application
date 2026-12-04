import { Suspense } from 'react';
import Link from 'next/link';
import { AuthForm } from '@/components/auth-form';

export default function LoginPage() {
  return (
    <main className="status-page auth-page">
      <Link href="/">← Back to AnnaConnect</Link>
      <p className="eyebrow">
        <span /> PHASE 2 / AUTHENTICATION
      </p>
      <h1>Sign in.</h1>
      <p className="auth-lead">
        Access your AnnaConnect profile and role permissions.
      </p>
      <Suspense fallback={<p>Loading sign-in form…</p>}>
        <AuthForm mode="login" />
      </Suspense>
    </main>
  );
}
