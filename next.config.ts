import type { NextConfig } from 'next';
const config: NextConfig = {
  output: 'standalone', // roda em qualquer VPS
  devIndicators: false,
  poweredByHeader: false,
  serverExternalPackages: ['pg'],
  headers: async () => [{ source: '/:path*', headers: [
    { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), browsing-topics=(), attribution-reporting=(), display-capture=()' },
    { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' }, { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' }, { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' }, { key: 'X-DNS-Prefetch-Control', value: 'off' },
    { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }] }],
};
export default config;
