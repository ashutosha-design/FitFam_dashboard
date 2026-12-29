import { useCallback, useEffect, useState } from 'react';
import { Gate } from '../pages/Gate';
import { openSession, type Session } from '../store/session';
import type { Store } from '../store/types';
import { MemoryProvider } from './memory';
import { PortalProvider, usePortal } from './portal';
import { go } from './router';
import { PlainShell, Shell } from './Shell';
import { UiProvider } from './ui';

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [demo, setDemo] = useState<Store | null>(null);

  const open = useCallback(async () => {
    try {
      setSession(await openSession());
    } catch (e) {
      console.error(e);
      setSession({ gate: 'offline' });
    }
  }, []);
  useEffect(() => void open(), [open]);

  const startDemo = useCallback(async () => {
    const [{ createMemoryStore }, { sampleFamily }] = await Promise.all([
      import('../store/memory'),
      import('../data/sample'),
    ]);
    setDemo(createMemoryStore(sampleFamily()));
    go('home');
  }, []);
  const leaveDemo = useCallback(() => {
    setDemo(null);
    go('home');
  }, []);

  const live = session?.gate === null ? session : null;
  const store = demo ?? live?.store;
  return (
    <UiProvider>
      {store ? (
        // The key starts everything afresh when switching between sample and real data.
        <PortalProvider
          key={demo ? 'demo' : 'live'}
          store={store}
          email={live?.email ?? ''}
          demo={!!demo}
          isAdmin={live?.role === 'admin'}
          leaveDemo={leaveDemo}
        >
          <OnePerson onDemo={startDemo} />
        </PortalProvider>
      ) : (
        <PlainShell>
          {session?.gate ? (
            <Gate session={session} onDemo={startDemo} onSignedIn={open} />
          ) : (
            <p className="wait">Opening your log…</p>
          )}
        </PlainShell>
      )}
    </UiProvider>
  );
}

/** Drafts and view choices belong to the person on screen. */
function OnePerson({ onDemo }: { onDemo: () => void }) {
  const { me } = usePortal();
  return (
    <MemoryProvider key={me?.id ?? 'none'}>
      <Shell onDemo={onDemo} />
    </MemoryProvider>
  );
}
