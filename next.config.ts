import type { NextConfig } from 'next';

// The whole app is static files. The browser talks to the database directly, so there is no server
// of ours in the middle: nothing to wait for, nothing to pay for, nothing holding a secret.
const nextConfig: NextConfig = {
  output: 'export',
  reactStrictMode: true,
  turbopack: { root: __dirname, rules: { '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' } } },
};
export default nextConfig;
