import dynamic from 'next/dynamic';
import { Component, useState, type ReactNode } from 'react';

import type { Insets } from '@/features/globe/camera-rig';

const Globe = dynamic(() => import('@/features/globe/globe'), { ssr: false });

function hasWebGl(): boolean {
  try {
    const context = document.createElement('canvas').getContext('webgl2');
    // Browsers allow only a few contexts at once, so hand this one back.
    context?.getExtension('WEBGL_lose_context')?.loseContext();
    return context !== null;
  } catch {
    return false;
  }
}

function NoGlobe({ reason }: { readonly reason: string }) {
  return (
    <div className="absolute inset-0 grid place-items-center p-6 lg:pl-96">
      <div className="max-w-sm space-y-2 text-center">
        <p className="text-xl font-semibold">The 3D globe can&rsquo;t run here</p>
        <p className="text-dim">{reason} Search, satellite details and tonight&rsquo;s passes still work.</p>
      </div>
    </div>
  );
}

class GlobeBoundary extends Component<{ readonly children: ReactNode }, { readonly failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return <NoGlobe reason="Something went wrong while drawing it. Reloading the page may help." />;
  }
}

/** The rest of the app does not depend on the globe, so it must survive without it. */
export function GlobeArea({ insets }: { readonly insets: Insets }) {
  const [supported] = useState(hasWebGl);
  if (!supported) {
    return <NoGlobe reason="It needs WebGL 2, which this browser or device has turned off." />;
  }
  return (
    <GlobeBoundary>
      <Globe insets={insets} />
    </GlobeBoundary>
  );
}
