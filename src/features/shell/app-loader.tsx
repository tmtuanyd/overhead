'use client';

import dynamic from 'next/dynamic';

import { Splash } from './splash';

/**
 * Everything below depends on the visitor's clock, address bar and graphics card, so there is
 * nothing useful to render on the server beyond the splash.
 */
export const AppLoader = dynamic(() => import('./app'), { ssr: false, loading: Splash });
