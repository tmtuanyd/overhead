import type { NextConfig } from 'next';

const isDev = process.env.NODE_ENV === 'development';

/**
 * 'unsafe-inline' for scripts is the price of a statically served page: Next.js inlines its
 * bootstrap data, and a nonce would force every visit through the server. The page renders
 * no user-supplied HTML, and everything it loads comes from its own origin.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  `connect-src 'self'${isDev ? ' ws:' : ''}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  turbopack: {
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' },
    },
    // satellite.js also ships WebAssembly builds that start workers from their own file, which
    // sends the bundler round in circles. We use its plain JavaScript SGP4 (docs/adr/0003).
    resolveAlias: {
      '#wasm-single-thread': './src/core/empty-module.ts',
      '#wasm-multi-thread': './src/core/empty-module.ts',
    },
  },
  // The snapshot is read with fs, which the bundler cannot see.
  outputFileTracingIncludes: { '/api/**': ['./data/snapshot/**'] },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'geolocation=(self), camera=(), microphone=()' },
        ],
      },
      {
        source: '/(earth|data)/(.*)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=2592000, stale-while-revalidate=31536000' }],
      },
    ];
  },
};

export default nextConfig;
