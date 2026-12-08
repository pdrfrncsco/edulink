function resolveBackendInternalOrigin() {
  const explicit = (process.env.BACKEND_INTERNAL_URL || '').trim();
  if (explicit) return explicit.replace(/\/+$/, '');

  const internalApi = (process.env.INTERNAL_API_URL || '').trim();
  if (internalApi) {
    try {
      return new URL(internalApi).origin;
    } catch {
      // Fallback below if INTERNAL_API_URL is malformed.
    }
  }

  return 'http://127.0.0.1:8000';
}

const BACKEND_INTERNAL_URL = resolveBackendInternalOrigin();

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  skipTrailingSlashRedirect: true,
  async rewrites() {
    return [
      {
        source: '/media/:path*',
        destination: `${BACKEND_INTERNAL_URL}/media/:path*`,
      },
      {
        source: '/api/:path*/',
        destination: `${BACKEND_INTERNAL_URL}/api/:path*/`,
      },
      {
        source: '/api/:path*',
        destination: `${BACKEND_INTERNAL_URL}/api/:path*/`,
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
      {
        protocol: 'http',
        hostname: '**',
      },
    ],
  },
};

export default nextConfig;
