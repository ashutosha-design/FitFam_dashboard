import { type ReactNode, useState } from 'react';
import { useUi } from '../app/ui';
import { Field, Form } from '../components/form';
import { config, type Session, signInWithGoogle, signInWithPassword, signOut } from '../store/session';

export const Mark = () => (
  <svg className="mark" viewBox="0 0 400 260" aria-hidden="true">
    <path d="M0 215L50 190L95 200L150 140L195 158L250 90L300 108L385 30V260H0Z" fill="var(--hot)" fillOpacity=".12" />
    <path
      d="M0 215L50 190L95 200L150 140L195 158L250 90L300 108L385 30"
      fill="none"
      stroke="var(--hot)"
      strokeWidth="6"
      strokeLinejoin="round"
      strokeLinecap="round"
    />
    <circle cx="385" cy="30" r="12" fill="var(--hot)" />
  </svg>
);

const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="gate card stk">
    <h1>{title}</h1>
    {children}
  </div>
);
const Retry = ({ children }: { children: ReactNode }) => (
  <button type="button" className="pri big" onClick={() => location.reload()}>
    {children}
  </button>
);

type Closed = Exclude<Session, { gate: null }>;
interface Props {
  session: Closed;
  onDemo: () => void;
  onSignedIn: () => Promise<void>;
}
/** What someone sees when there is something between them and their data. */
export function Gate({ session, onDemo, onSignedIn }: Props) {
  switch (session.gate) {
    case 'setup':
      return (
        <Card title="Connect your database">
          <p>
            Open <code>config.js</code> and fill in the Supabase project URL and publishable key, then upload the site
            again. The README has every step.
          </p>
          <div className="act">
            <button type="button" className="big" onClick={onDemo}>
              Try with sample data
            </button>
          </div>
        </Card>
      );
    case 'secret':
      return (
        <Card title="Wrong key in config.js">
          <p>
            That is the secret key, which gives anyone full access. Replace it with the publishable key, and create a
            new secret key in Supabase because this one was exposed.
          </p>
        </Card>
      );
    case 'nodb':
      return (
        <Card title="The database is not set up yet">
          <p>
            Run <code>supabase/schema.sql</code> in the Supabase SQL Editor, then reload this page.
          </p>
          <div className="act">
            <Retry>Reload</Retry>
          </div>
        </Card>
      );
    case 'offline':
      return (
        <Card title="Cannot reach your data">
          <p>
            Check your connection and try again. If it stays like this, the admin should check that the Supabase project
            is not paused.
          </p>
          <div className="act">
            <Retry>Try again</Retry>
          </div>
        </Card>
      );
    case 'denied':
      return (
        <Card title="You are not on the list yet">
          <p>
            You signed in as <b>{session.email}</b>. Ask the family admin to add exactly this address, then try again.
          </p>
          <div className="act">
            <Retry>Try again</Retry>
            <button type="button" className="big" onClick={signOut}>
              Use another account
            </button>
          </div>
        </Card>
      );
    case 'signin':
      return <SignIn error={session.error} onSignedIn={onSignedIn} />;
  }
}

function SignIn({ error, onSignedIn }: { error?: string | null; onSignedIn: () => Promise<void> }) {
  const { toast } = useUi();
  const [busy, setBusy] = useState(false);
  async function google() {
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (e) {
      console.error(e);
      setBusy(false);
      toast('Could not open Google sign-in. Try again.');
    }
  }
  async function password(form: FormData) {
    try {
      await signInWithPassword(String(form.get('email')).trim(), String(form.get('password')));
    } catch (e) {
      const wrong = (e as { status?: number }).status === 400;
      return toast(wrong ? 'That email and password do not match.' : 'Could not sign in. Try again.');
    }
    await onSignedIn();
  }
  return (
    <div className="welcome">
      <div className="stk">
        <h1>Track your training and see what changes</h1>
        <p>Sign in to open your log. Only invited people can get in.</p>
        {error && (
          <p className="bad" role="alert">
            {error}
          </p>
        )}
        <div className="act">
          <button type="button" className="pri big" disabled={busy} onClick={google}>
            Continue with Google
          </button>
        </div>
        {config().passwordSignIn && (
          <details className="all">
            <summary>Use an email and password</summary>
            <Form className="stk" onSubmit={password}>
              <Field label="Email" name="email" type="email" required autoComplete="username" />
              <Field label="Password" name="password" type="password" required autoComplete="current-password" />
              <div>
                <button type="submit" className="big">
                  Sign in
                </button>
              </div>
            </Form>
          </details>
        )}
      </div>
      <Mark />
    </div>
  );
}
