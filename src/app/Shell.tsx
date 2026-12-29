import { type ComponentType, lazy, type ReactNode, Suspense, useEffect } from 'react';
import { Icon, type IconName } from '../components/Icon';
import { Avatar } from '../components/ui';
import { AccountDialog } from '../dialogs/AccountDialog';
import { ProfileDialog } from '../dialogs/ProfileDialog';
import { firstName } from '../lib/format';
import { Mark } from '../pages/Gate';
import Home from '../pages/Home';
import { ErrorBoundary } from './ErrorBoundary';
import { usePortal } from './portal';
import { go, type LogTab, type Route, useRoute } from './router';
import { Overlays, useUi } from './ui';

// Home opens at once. The other pages load when they are first needed.
const LogPage = lazy(() => import('../pages/log/LogPage'));
const Calendar = lazy(() => import('../pages/Calendar'));
const Progress = lazy(() => import('../pages/progress/Progress'));
const Goals = lazy(() => import('../pages/goals/Goals'));
const Profile = lazy(() => import('../pages/Profile'));
const Family = lazy(() => import('../pages/Family'));

const PAGES: Partial<Record<Route, ComponentType>> = {
  home: Home,
  calendar: Calendar,
  progress: Progress,
  goals: Goals,
  profile: Profile,
};
const NAV: [IconName, string, Route][] = [
  ['home', 'Home', 'home'],
  ['log', 'Log', 'log-workout'],
  ['calendar', 'Calendar', 'calendar'],
  ['progress', 'Progress', 'progress'],
  ['goals', 'Goals', 'goals'],
];

const Brand = () => (
  <a className="brand" href="#home">
    R Fitness
  </a>
);

/** The frame before anyone is in: the name at the top and one message. */
export const PlainShell = ({ children }: { children: ReactNode }) => (
  <>
    <header id="top">
      <Brand />
    </header>
    <main id="main">{children}</main>
    <Overlays />
  </>
);

export function Shell({ onDemo }: { onDemo: () => void }) {
  const { me, ready, admin, email, demo } = usePortal();
  const { openDialog } = useUi();
  const route = useRoute();
  const section = route.split('-')[0];
  useEffect(() => {
    scrollTo(0, 0);
  }, [route]);

  return (
    <>
      <header id="top">
        <Brand />
        <nav id="nav" aria-label="Main">
          {me &&
            NAV.map(([icon, label, to]) => (
              <a
                key={icon}
                href={'#' + to}
                className={icon === section ? 'on' : ''}
                aria-current={icon === section ? 'page' : undefined}
              >
                <Icon name={icon} />
                {label}
              </a>
            ))}
        </nav>
        <span className="grow" />
        {admin && (
          <a id="fam" href="#family" className={route === 'family' ? 'on' : ''}>
            Family
          </a>
        )}
        {(me || !demo) && (
          <button id="who" type="button" aria-label="Your account" onClick={() => openDialog(<AccountDialog />)}>
            <Avatar name={me ? me.name : email.toUpperCase()} />
            <b>{me ? firstName(me.name) : 'Account'}</b>
          </button>
        )}
      </header>
      <Notice />
      <main id="main">
        <ErrorBoundary key={route + me?.id}>
          <Suspense fallback={<p className="wait">Opening…</p>}>
            {!ready ? <p className="wait">Opening your log…</p> : <Page route={route} onDemo={onDemo} />}
          </Suspense>
        </ErrorBoundary>
      </main>
      <Overlays />
    </>
  );
}

function Page({ route, onDemo }: { route: Route; onDemo: () => void }) {
  const { me, admin, demo } = usePortal();
  if (route === 'family' && admin) return <Family admin={admin} />;
  if (!me) return <Welcome onDemo={demo ? undefined : onDemo} />;
  if (route.startsWith('log-')) return <LogPage tab={route.slice(4) as LogTab} />;
  const Current = PAGES[route] ?? Home;
  return <Current />;
}

function Notice() {
  const { demo, leaveDemo, readOnly, me, ownProfiles, selectPerson, problem } = usePortal();
  let content: ReactNode = problem;
  if (demo)
    content = (
      <>
        Sample data, not saved.
        <button type="button" onClick={leaveDemo}>
          Leave sample data
        </button>
      </>
    );
  else if (readOnly)
    content = (
      <>
        Viewing {me?.name}'s data. You can look, not change.
        <button
          type="button"
          onClick={() => {
            selectPerson(null);
            go(ownProfiles.length ? 'home' : 'family');
          }}
        >
          {ownProfiles.length ? 'Back to mine' : 'Back to family'}
        </button>
      </>
    );
  return (
    <div id="note" role="status">
      {content}
    </div>
  );
}

function Welcome({ onDemo }: { onDemo?: () => void }) {
  const { openDialog } = useUi();
  return (
    <div className="welcome">
      <div className="stk">
        <h1>Track your training and see what changes</h1>
        <p>Workouts, food, sleep and weight in one place.</p>
        <div className="act">
          <button type="button" className="pri big" onClick={() => openDialog(<ProfileDialog />)}>
            Create your profile
          </button>
          {onDemo && (
            <button type="button" className="big" onClick={onDemo}>
              Try with sample data
            </button>
          )}
        </div>
      </div>
      <Mark />
    </div>
  );
}
