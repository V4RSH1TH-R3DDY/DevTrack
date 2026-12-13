import { useLayoutEffect, useRef } from 'react';
import { AlertCircle, Command, LoaderCircle, X } from 'lucide-react';
import { labels } from './api';
import { useAction } from './hooks';

export function Notice({ error, retry }) {
  if (!error) return null;
  return (
    <div className="notice" role="alert">
      <AlertCircle aria-hidden="true" />
      <span>{error}</span>
      {retry && <button className="button" onClick={retry}>Try again</button>}
    </div>
  );
}

export function Resource({ resource, children }) {
  if (resource.loading) return <div className="loading-state" role="status"><LoaderCircle aria-hidden="true" /> Loading…</div>;
  if (resource.error) return <Notice error={resource.error} retry={resource.refresh} />;
  return children(resource.data);
}

export function Brand() {
  return <><span className="brand-mark"><Command aria-hidden="true" /></span><span>DevTrack<span className="brand-period">.</span></span></>;
}

export function Avatar({ name, size = 'small' }) {
  const initials = name?.trim().split(/\s+/).slice(0, 2).map((part) => [...part][0]).join('');
  return <span className={`avatar avatar-${size}`} aria-hidden="true">{initials || '—'}</span>;
}

export function Heading({ title, eyebrow, children, description }) {
  return (
    <header className="page-heading">
      <div className="heading-copy">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {description && <p className="page-description">{description}</p>}
      </div>
      {children}
    </header>
  );
}

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <section className="panel empty-state">
      <span className="empty-icon"><Icon aria-hidden="true" /></span>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action}
    </section>
  );
}

export function Badge({ value }) {
  return <span className={`badge tone-${value.toLowerCase()}`}>{labels[value]}</span>;
}

export function Dialog({ title, onClose, pending, children }) {
  const dialog = useRef(null);
  useLayoutEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement;
    element.showModal();
    return () => {
      element.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog className="dialog" ref={dialog} aria-label={title} onCancel={(event) => {
      event.preventDefault();
      if (!pending) onClose();
    }}>
      <div className="dialog-heading">
        <h2>{title}</h2>
        <button type="button" className="button icon-button" aria-label="Close dialog" disabled={pending} onClick={onClose}><X /></button>
      </div>
      {children}
    </dialog>
  );
}

export function DeleteDialog({ title, message, onDelete, onClose }) {
  const action = useAction();
  return (
    <Dialog title={title} pending={action.pending} onClose={onClose}>
      <form className="form" onSubmit={(event) => {
        event.preventDefault();
        action.run(onDelete);
      }}>
        <fieldset disabled={action.pending}>
          <p>{message}</p>
          <Notice error={action.error} />
          <div className="actions">
            <button type="button" className="button" onClick={onClose}>Cancel</button>
            <button type="submit" className="button danger">{title}</button>
          </div>
        </fieldset>
      </form>
    </Dialog>
  );
}
