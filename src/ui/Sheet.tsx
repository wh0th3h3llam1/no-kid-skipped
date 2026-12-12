// Side sheet on native <dialog>: focus trap, Esc and inert background come from the platform.
import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';

export function Sheet({ open, onClose, title, children, side = 'right', labelledBy }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; side?: 'right' | 'left'; labelledBy?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const id = labelledBy ?? `sheet-${typeof title === 'string' ? title.replace(/\W+/g, '-').toLowerCase() : 'title'}`;
  return (
    <dialog ref={ref} className={`sheet sheet-${side}`} aria-labelledby={id} onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }} data-lenis-prevent>
      <div className="sheet-inner">
        <header className="sheet-head">
          <h2 id={id}>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        </header>
        <div className="sheet-body">{children}</div>
      </div>
    </dialog>
  );
}
