import Link from 'next/link';
import { AccountPanel } from '@/components/account-panel';

export default function AccountPage() {
  return (
    <main className="status-page auth-page">
      <Link href="/">← Back to AnnaConnect</Link>
      <p className="eyebrow">
        <span /> PHASE 2 / ACCOUNT & RBAC
      </p>
      <h1>Your account.</h1>
      <p className="auth-lead">
        Session authenticated via httpOnly cookies and refresh-token rotation.
      </p>
      <AccountPanel />
    </main>
  );
}
