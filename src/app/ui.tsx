import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

interface ToastState {
  id: number;
  message: string;
  undo?: () => void;
}
interface Ui {
  toast: (message: string, undo?: () => void) => void;
  openDialog: (content: ReactNode) => void;
  closeDialog: () => void;
}
const UiContext = createContext<
  (Ui & { toastState: ToastState | null; dialog: ReactNode; hideToast: () => void }) | null
>(null);

export function useUi(): Ui {
  const ui = useContext(UiContext);
  if (!ui) throw new Error('useUi needs a UiProvider');
  return ui;
}

export function UiProvider({ children }: { children: ReactNode }) {
  const [toastState, setToast] = useState<ToastState | null>(null);
  const [dialog, setDialog] = useState<ReactNode>(null);
  const toast = useCallback((message: string, undo?: () => void) => setToast({ id: Date.now(), message, undo }), []);
  const hideToast = useCallback(() => setToast(null), []);
  const closeDialog = useCallback(() => setDialog(null), []);

  useEffect(() => {
    if (!toastState) return;
    const t = setTimeout(hideToast, toastState.undo ? 7000 : 3500);
    return () => clearTimeout(t);
  }, [toastState, hideToast]);

  const value = useMemo(
    () => ({ toast, openDialog: setDialog, closeDialog, toastState, dialog, hideToast }),
    [toast, closeDialog, toastState, dialog, hideToast],
  );
  return <UiContext value={value}>{children}</UiContext>;
}

function Toast() {
  const { toastState: t, hideToast } = useContext(UiContext)!;
  return (
    <div id="toast" role="status" aria-live="polite" className={t ? 'on' : ''}>
      {t && (
        <>
          <span>{t.message}</span>
          {t.undo ? (
            <button
              type="button"
              onClick={() => {
                hideToast();
                t.undo?.();
              }}
            >
              Undo
            </button>
          ) : (
            <span />
          )}
        </>
      )}
    </div>
  );
}

/** Shows the open dialog and the toast. A modal dialog covers the page, so while one is open the toast sits inside it. */
export function Overlays() {
  const { dialog } = useContext(UiContext)!;
  return dialog ? (
    <Modal content={dialog}>
      {dialog}
      <Toast />
    </Modal>
  ) : (
    <Toast />
  );
}

function Modal({ content, children }: { content: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { closeDialog } = useUi();
  // A layout effect closes it before it leaves the page, so focus goes back to the button that opened it.
  useLayoutEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  useEffect(() => {
    ref.current!.scrollTop = 0;
  }, [content]);
  return (
    <dialog ref={ref} aria-labelledby="dlgt" onCancel={closeDialog}>
      {children}
    </dialog>
  );
}
