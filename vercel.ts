/**
 * How Vercel builds and serves the website. The Supabase project comes from
 * the environment, so that a copy of Juggle only needs its own settings.
 */
const project = process.env.EXPO_PUBLIC_SUPABASE_URL?.replace(/\/$/, '');
const service = `${project}/functions/v1/mcp`;

/** What the page may load and reach. */
const allowed = [
  "default-src 'self'",
  "script-src 'self'",
  // React Native for the web writes its styles into the page.
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  `connect-src 'self'${project ? ` ${project}` : ''}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  // Nobody can put the page that lets an AI in inside their own.
  "frame-ancestors 'none'",
].join('; ');

export const config = {
  framework: null,
  buildCommand: 'pnpm exec expo export -p web',
  outputDirectory: 'dist',
  rewrites: [
    // AI apps connect to Juggle's own address, not to the database's.
    ...(project
      ? [
          { source: '/mcp', destination: service },
          { source: '/mcp/:path*', destination: `${service}/:path*` },
          {
            source: '/.well-known/oauth-protected-resource/mcp',
            destination: `${service}/oauth-protected-resource`,
          },
        ]
      : []),
    // Every other address is a page of the app, but AI apps also look for
    // files under .well-known and have to hear when there is none.
    { source: '/((?!\\.well-known/|_expo/).*)', destination: '/index.html' },
  ],
  headers: [
    {
      source: '/(.*)',
      headers: [
        { key: 'Content-Security-Policy', value: allowed },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        {
          key: 'Permissions-Policy',
          value: 'camera=(), microphone=(), geolocation=()',
        },
      ],
    },
    {
      // Their names change with what is in them.
      source: '/_expo/static/(.*)',
      headers: [
        {
          key: 'Cache-Control',
          value: 'public, max-age=31536000, immutable',
        },
      ],
    },
  ],
};
