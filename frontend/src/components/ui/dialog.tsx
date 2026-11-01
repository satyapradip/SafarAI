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
 * - lock page scrolling and make the rest of the page `inert` while open. Nested layers stack: only the
 *   innermost handles keys and is interactive.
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
}: ModalLayerProps & { placement: 'center' | 'right' | 'left' }) {
  const panelRef = React.useRef<HTMLDivElement>(null);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  React.useEffect(() => {
    if (!open) return;
    const layer = pushLayer();
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;

    // Everything outside this layer is inert (not focusable, clickable or exposed to assistive technology)
    // while it is open. Only the attributes set here are removed; an outer layer made inert by an inner one
    // becomes interactive again when the inner one closes. Next.js' route announcer stays live.
    const madeInert = Array.from(document.body.children).filter(
      (el): el is HTMLElement =>
        el instanceof HTMLElement && el !== rootRef.current && !el.inert && el.tagName !== 'NEXT-ROUTE-ANNOUNCER'
    );
    for (const el of madeInert) el.inert = true;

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
      for (const el of madeInert) el.inert = false;
      removeLayer(layer);
      if (openLayerCount() === 0) document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open, initialFocusRef]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={rootRef}
      className={cn(
        'fixed inset-0 z-50 flex',
        placement === 'center' ? 'items-center justify-center p-4' : placement === 'right' ? 'justify-end' : 'justify-start'
      )}
    >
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
            : placement === 'right'
              ? 'h-full w-full sm:max-w-md bg-surface shadow-overlay animate-slideLeft'
              : 'h-full w-[85vw] max-w-xs bg-surface shadow-overlay animate-slideRight',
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

/** A side sheet (drawer): from the right edge by default (full width on small screens), or from the left for navigation. */
export function Sheet({ side = 'right', ...props }: DialogProps & { side?: 'left' | 'right' }) {
  return <ModalLayer {...props} placement={side} />;
}
