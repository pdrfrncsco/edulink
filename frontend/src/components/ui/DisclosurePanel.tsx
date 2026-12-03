'use client';

import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from './cn';

export interface DisclosurePanelProps {
  title: string;
  subtitle?: string;
  badge?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  id?: string;
}

/**
 * Progressive disclosure block built on native `<details>` and `<summary>`.
 * Keeps the disclosure marker next to the label (without headings inside `<summary>`)
 * so keyboard navigation, find-in-page, and reduced-motion preferences work reliably.
 */
export function DisclosurePanel({
  title,
  subtitle,
  badge,
  defaultOpen = false,
  children,
  className,
  contentClassName,
  id,
}: DisclosurePanelProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className={cn('edulink-disclosure', className)}>
      <details
        id={id}
        open={isOpen}
        onToggle={(event) => setIsOpen(event.currentTarget.open)}
        className="rounded-xl border border-stone-200/90 bg-stone-50/70"
      >
        <summary className="px-4 py-3 text-left select-none hover:bg-stone-100/70 transition rounded-xl">
          <span className="flex items-start gap-2.5 min-w-0 flex-1">
            <ChevronDown
              className="edulink-disclosure-chevron mt-0.5 h-4 w-4 shrink-0 text-stone-500"
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold text-stone-900 leading-snug">{title}</span>
              {subtitle && (
                <span className="mt-0.5 block text-[11px] text-stone-500 leading-relaxed">{subtitle}</span>
              )}
            </span>
          </span>
          {badge && (
            <span className="ml-2 shrink-0 rounded-full border border-stone-200 bg-white px-2.5 py-0.5 text-[10px] font-semibold text-stone-700">
              {badge}
            </span>
          )}
        </summary>

        <div className={cn('border-t border-stone-200/80 bg-white px-4 py-4 rounded-b-xl', contentClassName)}>
          {children}
        </div>
      </details>
    </div>
  );
}
