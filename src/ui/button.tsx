import type { ButtonHTMLAttributes } from 'react';

import { Icon } from './icons';

type Props = ButtonHTMLAttributes<HTMLButtonElement>;

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-field transition-colors duration-150 ' +
  'disabled:cursor-not-allowed disabled:opacity-40';

/** The one thing we would like the visitor to do here. */
export function PrimaryButton({ className = '', ...props }: Props) {
  return (
    <button
      type="button"
      className={`${BASE} min-h-11 bg-sun px-4 font-semibold text-black hover:bg-sun-bright active:bg-sun-deep ${className}`}
      {...props}
    />
  );
}

export function QuietButton({ className = '', ...props }: Props) {
  return (
    <button
      type="button"
      className={`${BASE} min-h-11 bg-field px-4 font-medium text-ink hover:bg-raise active:bg-press ${className}`}
      {...props}
    />
  );
}

export function IconButton({
  icon,
  label,
  className = '',
  ...props
}: Props & { readonly icon: Parameters<typeof Icon>[0]['name']; readonly label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`${BASE} size-11 text-ink hover:bg-raise active:bg-press ${className}`}
      {...props}
    >
      <Icon name={icon} />
    </button>
  );
}
