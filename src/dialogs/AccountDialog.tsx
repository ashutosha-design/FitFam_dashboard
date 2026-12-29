import { usePortal } from '../app/portal';
import { go } from '../app/router';
import { useUi } from '../app/ui';
import { CloseButton } from '../components/form';
import { Avatar } from '../components/ui';
import { signOut } from '../store/session';

export function AccountDialog() {
  const { email, demo, me, ownProfiles, selectPerson } = usePortal();
  const { closeDialog } = useUi();
  return (
    <>
      <h2 id="dlgt">{ownProfiles.length > 1 ? 'Who is this?' : 'Your account'}</h2>
      {!demo && <small>Signed in as {email}</small>}
      <ul className="rows" style={{ margin: '10px 0' }}>
        {ownProfiles.map((p) => (
          <li key={p.id}>
            <Avatar name={p.name} />
            <b className="t">{p.name}</b>
            {p.id === me?.id ? (
              <button
                type="button"
                className="pri"
                onClick={() => {
                  closeDialog();
                  go('profile');
                }}
              >
                Profile
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  closeDialog();
                  selectPerson(p.id);
                }}
              >
                Switch
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="act">
        {!demo && (
          <button type="button" onClick={signOut}>
            Sign out
          </button>
        )}
        <CloseButton />
      </div>
    </>
  );
}
