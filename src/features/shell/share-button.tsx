import { useEffect, useState } from 'react';

import { Icon } from '@/ui/icons';
import { shareUrl } from './use-url-state';

export function ShareButton() {
  const [result, setResult] = useState<'copied' | 'failed' | null>(null);
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(null), 2500);
    return () => clearTimeout(timer);
  }, [result]);
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(shareUrl());
      setResult('copied');
    } catch {
      setResult('failed');
    }
  };
  return (
    <button
      type="button"
      onClick={() => void copy()}
      title="Includes the satellite, time and filters, but not your location"
      className="flex min-h-11 items-center gap-2 rounded-md text-sm text-dim hover:text-ink"
    >
      <Icon name="link" />
      <span role="status">
        {result === 'copied'
          ? 'Link copied'
          : result === 'failed'
            ? 'Copy it from the address bar'
            : 'Copy link to this view'}
      </span>
    </button>
  );
}
