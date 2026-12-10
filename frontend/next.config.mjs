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

const SECURITY_HEADERS = [
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff',
  },
  {
    key: 'X-Frame-Options',
    value: 'SAMEORIGIN',
  },
  {
    key: 'Referrer-Policy',
    value: 'strict-origin-when-cross-origin',
  },
  {
    key: 'Permissions-Policy',
    value: 'camera=(self), microphone=(), geolocation=()',
  },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  skipTrailingSlashRedirect: true,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: SECURITY_HEADERS,
      },
    ];
  },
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
        hostname: 'edulink.ao',
      },
      {
        protocol: 'https',
        hostname: '**.edulink.ao',
      },
      {
        protocol: 'https',
        hostname: '**.edu.ao',
      },
      {
        protocol: 'https',
        hostname: '**.r2.cloudflarestorage.com',
      },
      {
        protocol: 'http',
        hostname: 'localhost',
      },
      {
        protocol: 'http',
        hostname: '127.0.0.1',
      },
    ],
  },
};

export default nextConfig;
