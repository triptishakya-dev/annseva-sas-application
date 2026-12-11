import { Suspense } from 'react';
import Link from 'next/link';
import { AuthForm } from '@/components/auth-form';

export default function RegisterPage() {
  return (
    <main className="status-page auth-page">
      <Link href="/">← Back to AnnaConnect</Link>
      <p className="eyebrow">
        <span /> A PLACE WHERE YOU BELONG
      </p>
      <h1>Join AnnaConnect.</h1>
      <p className="auth-lead">
        Find a meal, share what you can, and be part of a community that cares.
      </p>
      <Suspense fallback={<p>Loading registration form…</p>}>
        <AuthForm mode="register" />
      </Suspense>
    </main>
  );
}
