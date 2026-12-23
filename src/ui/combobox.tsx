'use client';

import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';

import { Icon } from './icons';

export interface Option<T> {
  readonly key: string;
  readonly value: T;
  readonly title: string;
  readonly detail: string;
}

interface Props<T> {
  readonly label: string;
  readonly placeholder: string;
  readonly text: string;
  readonly onText: (text: string) => void;
  readonly options: readonly Option<T>[];
  readonly onChoose: (value: T) => void;
  readonly onFocus?: () => void;
  /** Shown instead of the list when there is text but nothing to offer. */
  readonly empty: ReactNode;
}

/** A text box with suggestions, following the ARIA combobox pattern with a listbox popup. */
export function Combobox<T>(props: Props<T>) {
  const { label, placeholder, text, onText, options, onChoose, onFocus, empty } = props;
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const showing = open && text.trim() !== '';
  const current = Math.min(active, options.length - 1);

  const choose = (option: Option<T>): void => {
    setOpen(false);
    onChoose(option.value);
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      if (options.length > 0) setActive((current + step + options.length) % options.length);
    } else if (event.key === 'Enter' && showing && options.length > 0) {
      event.preventDefault();
      choose(options[current]);
    } else if (event.key === 'Escape' && showing) {
      // Only closes the list; without this the same key would also close the panel.
      event.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <div className="flex h-12 items-center gap-2.5 rounded-field bg-field px-3.5 text-dim transition-colors focus-within:bg-raise hover:bg-raise">
        <Icon name="search" />
        <input
          type="text"
          role="combobox"
          aria-label={label}
          aria-expanded={showing}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={showing && options.length > 0 ? `${id}-${current}` : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder={placeholder}
          value={text}
          onChange={(event) => {
            onText(event.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => {
            setOpen(true);
            onFocus?.();
          }}
          onKeyDown={onKeyDown}
          className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-dim"
        />
      </div>
      {showing && (
        <div className="absolute inset-x-0 top-full z-20 mt-1.5 max-h-96 overflow-y-auto rounded-field bg-raise p-1.5 shadow-2xl">
          {options.length === 0 && <p className="px-2.5 py-2 text-sm text-dim">{empty}</p>}
          <ul id={`${id}-list`} role="listbox" aria-label={label}>
            {options.map((option, index) => (
              <li
                key={option.key}
                id={`${id}-${index}`}
                role="option"
                aria-selected={index === current}
                // Keeps focus in the text box, so the list is still open when the click lands.
                onPointerDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
                onPointerMove={() => setActive(index)}
                className="flex cursor-pointer items-baseline justify-between gap-3 rounded-md px-2.5 py-2.5 aria-selected:bg-press"
              >
                <span className="truncate">{option.title}</span>
                <span className="shrink-0 text-sm text-dim">{option.detail}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
