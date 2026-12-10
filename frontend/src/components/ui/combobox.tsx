'use client';

import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Combobox (search + listbox) — DESIGN.md v5 §32. Owns the ARIA pattern and keyboard handling: ArrowDown/Up
 * move through results, Enter chooses the active one, Escape closes the list. Searching, result status and
 * wording belong to the caller (e.g. wizard/PlaceSearchField), which passes `status` and `statusContent`.
 */
export type ComboboxStatus = 'idle' | 'loading' | 'results' | 'empty' | 'error';

export interface ComboboxProps<T> {
  label: string;
  placeholder?: string;
  inputValue: string;
  onInputChange: (value: string) => void;
  options: T[];
  getOptionKey: (option: T) => string;
  renderOption: (option: T) => React.ReactNode;
  onSelect: (option: T) => void;
  status: ComboboxStatus;
  /** Shown in the polite status region under the input (selected value, "Searching…", empty, error). */
  statusContent?: React.ReactNode;
  /** Validation message; shown only when `showError` is set. */
  error?: string | null;
  showError?: boolean;
  leadingIcon?: React.ReactNode;
  /** Shown at the end of the input when not loading (e.g. a check mark for a chosen value). */
  trailingIcon?: React.ReactNode;
}

export function Combobox<T>({
  label,
  placeholder,
  inputValue,
  onInputChange,
  options,
  getOptionKey,
  renderOption,
  onSelect,
  status,
  statusContent,
  error,
  showError = false,
  leadingIcon,
  trailingIcon,
}: ComboboxProps<T>) {
  const id = React.useId();
  const inputId = `${id}-input`;
  const listId = `${id}-list`;
  const statusId = `${id}-status`;
  const errorId = `${id}-error`;

  const [open, setOpen] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(-1);

  // New results reset the active option.
  React.useEffect(() => setActiveIndex(-1), [options]);

  const choose = (option: T) => {
    onSelect(option);
    setOpen(false);
    setActiveIndex(-1);
  };

  const hasResults = status === 'results' && options.length > 0;
  const listVisible = open && hasResults;
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && open) {
      // A query edit clears the active option. Enter belongs to the picker until it closes.
      e.preventDefault();
      if (!e.nativeEvent.isComposing && listVisible && activeIndex >= 0 && options[activeIndex] !== undefined) {
        choose(options[activeIndex]);
      }
      return;
    }
    if (e.key === 'ArrowDown' && hasResults) {
      e.preventDefault();
      setOpen(true);
      setActiveIndex((i) => (i + 1) % options.length);
    } else if (e.key === 'ArrowUp' && hasResults) {
      e.preventDefault();
      setOpen(true);
      setActiveIndex((i) => (i <= 0 ? options.length - 1 : i - 1));
    } else if (e.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  const invalid = showError && !!error;
  const describedBy = [statusId, invalid ? errorId : null].filter(Boolean).join(' ');

  return (
    <div className="relative">
      <label htmlFor={inputId} className="block text-sm font-medium text-slate-900 mb-1.5">
        {label}
      </label>
      <div className="relative">
        {leadingIcon && (
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400" aria-hidden="true">
            {leadingIcon}
          </span>
        )}
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={listVisible}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={listVisible && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          autoComplete="off"
          value={inputValue}
          placeholder={placeholder}
          onChange={(e) => {
            setActiveIndex(-1);
            onInputChange(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={handleKeyDown}
          className={cn(
            'w-full min-h-[48px] pr-10 py-3 rounded-control border bg-surface text-sm text-slate-900 placeholder:text-slate-500',
            'transition-colors duration-micro ease-standard focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2',
            leadingIcon ? 'pl-10' : 'pl-3.5',
            invalid ? 'border-crimson-600' : 'border-slate-200 hover:border-slate-300'
          )}
        />
        <span className="absolute right-3.5 top-1/2 -translate-y-1/2" aria-hidden="true">
          {status === 'loading' ? <Loader2 className="w-4 h-4 text-slate-400 animate-spin" /> : trailingIcon}
        </span>
      </div>

      {listVisible && (
        <ul
          id={listId}
          role="listbox"
          aria-label={`${label} results`}
          className="absolute z-30 mt-1 w-full max-h-64 overflow-y-auto rounded-control border border-slate-200 bg-surface shadow-raised py-1"
        >
          {options.map((option, idx) => (
            <li
              key={getOptionKey(option)}
              id={`${listId}-${idx}`}
              role="option"
              aria-selected={idx === activeIndex}
              // mousedown, not click: choosing must happen before the input's blur closes the list.
              onMouseDown={(e) => {
                e.preventDefault();
                choose(option);
              }}
              onMouseEnter={() => setActiveIndex(idx)}
              className={cn('px-3.5 py-2.5 cursor-pointer text-sm', idx === activeIndex ? 'bg-azure-50 text-slate-900' : 'text-slate-700')}
            >
              {renderOption(option)}
            </li>
          ))}
        </ul>
      )}

      <div id={statusId} role="status" aria-live="polite" className="mt-1.5 min-h-[1.25rem] text-xs">
        {statusContent ?? (status === 'results' && !open ? <span className="text-slate-600">Choose a result.</span> : null)}
      </div>

      {invalid && (
        <p id={errorId} className="mt-0.5 text-xs font-medium text-crimson-700" data-testid="combobox-error">
          {error}
        </p>
      )}
    </div>
  );
}
