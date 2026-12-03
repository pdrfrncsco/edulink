'use client';

import React, { useId } from 'react';
import { X } from 'lucide-react';
import { cn } from './cn';
import { useDialogElement } from './useDialogElement';

export type DrawerSize = 'md' | 'lg' | 'xl';

export interface SlideOverDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  description?: string;
  size?: DrawerSize;
  dismissible?: boolean;
  closeLabel?: string;
  headerActions?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

const DRAWER_SIZE_CLASSES: Record<DrawerSize, string> = {
  md: 'max-w-md',
  lg: 'max-w-xl',
  xl: 'max-w-3xl',
};

/**
 * Right-docked slide-over inspection panel backed by native `<dialog>` top-layer semantics.
 * Keeps sticky header/footer visible while scrolling detailed secondary inspection workspaces.
 */
export function SlideOverDrawer({
  open,
  onClose,
  title,
  eyebrow,
  description,
  size = 'xl',
  dismissible = true,
  closeLabel = 'Fechar painel',
  headerActions,
  footer,
  children,
  className,
}: SlideOverDrawerProps) {
  const { dialogRef, closedByProp } = useDialogElement({ open, dismissible, onClose });
  const titleId = useId();
  const descriptionId = useId();

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      {...closedByProp}
      className={cn(
        'edulink-drawer ml-auto mr-0 my-0 h-dvh max-h-dvh w-full border-l border-stone-200/90 bg-white p-0 text-stone-900 shadow-2xl sm:rounded-l-2xl',
        DRAWER_SIZE_CLASSES[size],
        className
      )}
    >
      <div className="flex h-full flex-col">
        <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-stone-200/90 bg-white/95 px-5 py-4 backdrop-blur-xs sm:px-6">
          <div className="min-w-0 space-y-1">
            {eyebrow && (
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-teal-700">
                {eyebrow}
              </span>
            )}
            <h2 id={titleId} className="font-heading text-lg font-bold tracking-tight text-stone-900 leading-snug truncate">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="text-xs text-stone-500 leading-relaxed">
                {description}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {headerActions}
            {dismissible && (
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                aria-label={closeLabel}
                className="rounded-lg border border-stone-200 p-2 text-stone-500 hover:bg-stone-50 hover:text-stone-900 transition"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-5">
          {children}
        </div>

        {footer && (
          <footer className="sticky bottom-0 z-10 border-t border-stone-200/90 bg-stone-50/95 px-5 py-3.5 sm:px-6 flex flex-wrap items-center justify-end gap-2">
            {footer}
          </footer>
        )}
      </div>
    </dialog>
  );
}
