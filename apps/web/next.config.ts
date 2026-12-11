import type { NextConfig } from 'next';
import path from 'node:path';
const nextConfig: NextConfig = {
  output: 'standalone',
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        pathname: '/photo-1789990642068-0840cf55e1cf',
        search: '?auto=format&fit=crop&w=1000&q=80',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        pathname: '/photo-1711153419402-336ee48f2138',
        search: '?auto=format&fit=crop&w=1000&q=80',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        pathname: '/photo-1680993032090-1ef7ea9b51e5',
        search: '?auto=format&fit=max&w=1400&q=85',
      },
    ],
  },
  outputFileTracingRoot: path.join(import.meta.dirname, '../..'),
  transpilePackages: ['@annaconnect/shared'],
  experimental: { agentFeedback: true },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    root: path.join(import.meta.dirname, '../..'),
    rules: { '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' } },
  },
};
export default nextConfig;
