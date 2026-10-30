'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import { FOCUSABLE_SELECTOR, focusTrapTarget, isTopLayer, openLayerCount, pushLayer, removeLayer } from '@/lib/modal-stack';
import { cn } from '@/lib/utils';

/**
 * Modal layers — DESIGN.md v5 §§28–32. <Dialog> is centred; <Sheet> slides in from the right. Both:
 * - render in a portal with a backdrop, as role="dialog" with aria-modal and an accessible name;
 * - move focus inside on open (the `initialFocusRef` element, else the first focusable, else the panel),
 *   trap Tab, close on Escape or a backdrop click, and return focus to where it was on close;
 * - lock page scrolling while open. Nested layers stack: only the innermost handles keys.
 * Motion is the token drawer/fade animation, removed under reduced motion (globals.css).
 */
interface ModalLayerProps {
  open: boolean;
  onClose: () => void;
  /** id of the visible heading that names the dialog (preferred), or an `aria-label`. */
  'aria-labelledby'?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  /** Close when the backdrop is clicked (default true). */
  closeOnBackdrop?: boolean;
  className?: string;
  children: React.ReactNode;
}

function ModalLayer({
  open,
  onClose,
  initialFocusRef,
  closeOnBackdrop = true,
  className,
  children,
  placement,
  ...aria
}: ModalLayerProps & { placement: 'center' | 'right' }) {
  const panelRef = React.useRef<HTMLDivElement>(null);
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  React.useEffect(() => {
    if (!open) return;
    const layer = pushLayer();
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;

    const focusables = () =>
      panel ? Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => el.getClientRects().length > 0) : [];

    (initialFocusRef?.current ?? focusables()[0] ?? panel)?.focus();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (!isTopLayer(layer)) return;
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusables();
      const target = focusTrapTarget(items.length, items.indexOf(document.activeElement as HTMLElement), event.shiftKey);
      if (target === null) return;
      event.preventDefault();
      (target === -1 ? panel : items[target])?.focus();
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      removeLayer(layer);
      if (openLayerCount() === 0) document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open, initialFocusRef]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div className={cn('fixed inset-0 z-50 flex', placement === 'center' ? 'items-center justify-center p-4' : 'justify-end')}>
      <div
        className="absolute inset-0 bg-obsidian/60 animate-fadeIn"
        aria-hidden="true"
        onClick={closeOnBackdrop ? () => onCloseRef.current() : undefined}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        {...aria}
        className={cn(
          'relative flex flex-col focus:outline-none',
          placement === 'center'
            ? 'w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-panel bg-surface shadow-overlay animate-fadeIn'
            : 'h-full w-full sm:max-w-md bg-surface shadow-overlay animate-slideLeft',
          className
        )}
      >
        {children}
      </div>
    </div>,
    document.body
  );
}

export type DialogProps = ModalLayerProps;

/** A centred modal dialog. */
export function Dialog(props: DialogProps) {
  return <ModalLayer {...props} placement="center" />;
}

/** A side sheet (drawer) from the right edge; full width on small screens. */
export function Sheet(props: DialogProps) {
  return <ModalLayer {...props} placement="right" />;
}
