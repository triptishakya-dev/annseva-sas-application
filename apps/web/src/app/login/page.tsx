import { Suspense } from 'react';
import Link from 'next/link';
import { AuthForm } from '@/components/auth-form';

export default function LoginPage() {
  return (
    <main className="status-page auth-page">
      <Link href="/">← Back to AnnaConnect</Link>
      <p className="eyebrow">
        <span /> A PLACE WHERE YOU BELONG
      </p>
      <h1>Sign in.</h1>
      <p className="auth-lead">
        Welcome back. A good meal and a caring community are never far away.
      </p>
      <Suspense fallback={<p>Loading sign-in form…</p>}>
        <AuthForm mode="login" />
      </Suspense>
    </main>
  );
}
