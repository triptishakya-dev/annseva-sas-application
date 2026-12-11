import Link from 'next/link';
import { AccountPanel } from '@/components/account-panel';

export default function AccountPage() {
  return (
    <main className="status-page auth-page">
      <Link href="/">← Back to AnnaConnect</Link>
      <p className="eyebrow">
        <span /> YOUR PLACE IN THE COMMUNITY
      </p>
      <h1>Your account.</h1>
      <p className="auth-lead">
        Your profile, your shared meals, and your connection to the community.
      </p>
      <AccountPanel />
    </main>
  );
}
