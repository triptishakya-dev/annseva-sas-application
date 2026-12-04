import { Suspense } from 'react';
import Link from 'next/link';
import { AuthForm } from '@/components/auth-form';

export default function RegisterPage() {
  return (
    <main className="status-page auth-page">
      <Link href="/">← Back to AnnaConnect</Link>
      <p className="eyebrow">
        <span /> PHASE 2 / AUTHENTICATION
      </p>
      <h1>Join AnnaConnect.</h1>
      <p className="auth-lead">
        Create a community member or organiser account.
      </p>
      <Suspense fallback={<p>Loading registration form…</p>}>
        <AuthForm mode="register" />
      </Suspense>
    </main>
  );
}
