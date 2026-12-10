import { NextRequest, NextResponse } from 'next/server';
import { isDevTunnelHost } from './lib/siteUrls';

const ROOT_DOMAIN = (process.env.NEXT_PUBLIC_ROOT_DOMAIN || 'edulink.ao')
  .toLowerCase()
  .replace(/^www\./, '')
  .split(':')[0];

// Ative como 'true' apenas de forma temporária se ainda não existir src/app/page.tsx
const FALLBACK_ROOT_TO_ADMIN = process.env.NEXT_PUBLIC_ROOT_FALLBACK_ADMIN === 'true';

const LOCAL_ROOT_HOSTS = new Set(['localhost', '127.0.0.1']);
const INFRA_SUBDOMAINS = new Set(['api', 'auth', 'sso', 'cdn', 'static', 'status']);
const SAFE_HOSTNAME_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

export const config = {
  matcher: [
    /*
     * Interceta todas as rotas aplicacionais exceto:
     * - /api/*
     * - /_next/static/* e /_next/image/*
     * - ficheiros estáticos em qualquer profundidade (.png, .svg, .js, .css, .woff2, etc.)
     */
    '/((?!api/|_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|mjs|map|woff|woff2|ttf|otf|webmanifest|txt|xml|pdf)$).*)',
  ],
};

function getNormalizedHost(req: NextRequest): string {
  const rawHost =
    req.headers.get('x-forwarded-host') ||
    req.headers.get('host') ||
    'localhost';
  // Em cadeias de proxies (Nginx -> Caddy -> Next.js), usa o primeiro host
  const primaryHost = rawHost.split(',')[0].trim().toLowerCase();
  const stripped = primaryHost.split(':')[0].replace(/\.$/, '');
  if (!stripped || !SAFE_HOSTNAME_RE.test(stripped)) {
    return 'localhost';
  }
  return stripped;
}

function sanitizedNextHeaders(req: NextRequest, siteHost?: string): Headers {
  const requestHeaders = new Headers(req.headers);
  if (siteHost) {
    requestHeaders.set('x-edulink-site-host', siteHost);
  } else {
    // Impede que um cliente externo falsifique x-edulink-site-host em rotas /sites/* diretas
    requestHeaders.delete('x-edulink-site-host');
  }
  return requestHeaders;
}

function nextWithoutSpoofedSiteHost(req: NextRequest) {
  return NextResponse.next({
    request: { headers: sanitizedNextHeaders(req) },
  });
}

function rewritePreservingQuery(req: NextRequest, targetPathname: string, siteHost?: string) {
  const rewriteUrl = req.nextUrl.clone();
  rewriteUrl.pathname = targetPathname;
  return NextResponse.rewrite(rewriteUrl, {
    request: { headers: sanitizedNextHeaders(req, siteHost) },
  });
}

function normalizePrefixedPath(pathname: string, prefix: '/admin' | '/ops' | '/portal'): string {
  const stripped = pathname.replace(new RegExp(`^${prefix}`), '');
  if (!stripped || stripped === '/') {
    return prefix;
  }
  return `${prefix}${stripped.startsWith('/') ? stripped : `/${stripped}`}`;
}

export default function middleware(req: NextRequest) {
  const hostname = getNormalizedHost(req);
  const { pathname } = req.nextUrl;

  // 1. Rotas públicas explícitas (/verify, /consent e /parceiro) funcionam em qualquer host
  if (
    pathname.startsWith('/verify') ||
    pathname.startsWith('/consent') ||
    pathname.startsWith('/parceiro')
  ) {
    return nextWithoutSpoofedSiteHost(req);
  }

  // 2. Normalização canónica de "www." (evita falha de lookup no banco de dados)
  if (hostname.startsWith('www.')) {
    const apexHost = hostname.slice(4);
    if (apexHost && SAFE_HOSTNAME_RE.test(apexHost)) {
      const redirectUrl = req.nextUrl.clone();
      redirectUrl.hostname = apexHost;
      const isLocal = apexHost === 'localhost' || apexHost.endsWith('.localhost');
      if (!isLocal) {
        redirectUrl.port = '';
      }
      return NextResponse.redirect(redirectUrl, 308);
    }
  }

  // Identificação estrita dos hosts da infraestrutura EduLink
  const isRootHost =
    hostname === ROOT_DOMAIN ||
    LOCAL_ROOT_HOSTS.has(hostname) ||
    isDevTunnelHost(hostname);
  const isOpsHost = hostname === `ops.${ROOT_DOMAIN}` || hostname === 'ops.localhost';
  const isAdminHost = hostname === `admin.${ROOT_DOMAIN}` || hostname === 'admin.localhost';
  const isPortalHost = hostname === `portal.${ROOT_DOMAIN}` || hostname === 'portal.localhost';

  // 3. Nunca reescrever subdomínios de infraestrutura (api.edulink.ao, auth.edulink.ao) para /sites
  if (hostname.endsWith(`.${ROOT_DOMAIN}`)) {
    const sub = hostname.slice(0, -(ROOT_DOMAIN.length + 1));
    if (INFRA_SUBDOMAINS.has(sub)) {
      return nextWithoutSpoofedSiteHost(req);
    }
  }

  // 4. Nos hosts da plataforma (raiz, ops.*, admin.*, portal.*), preservar rotas explícitas
  //    (/sites/*, /ops/*, /admin/*, /portal/*) antes da reescrita por subdomínio
  const isPlatformSurfaceHost = isRootHost || isOpsHost || isAdminHost || isPortalHost;
  if (isPlatformSurfaceHost) {
    if (pathname === '/sites' || pathname.startsWith('/sites/')) {
      return nextWithoutSpoofedSiteHost(req);
    }
    for (const prefix of ['/ops', '/admin', '/portal'] as const) {
      if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
        return rewritePreservingQuery(req, normalizePrefixedPath(pathname, prefix));
      }
    }
  }

  // 5. Backoffice Interno EduLink (equipa operacional — /ops)
  if (isOpsHost) {
    return rewritePreservingQuery(req, normalizePrefixedPath(pathname, '/ops'));
  }

  // 6. Portal Administrativo da Escola (/admin)
  if (isAdminHost) {
    return rewritePreservingQuery(req, normalizePrefixedPath(pathname, '/admin'));
  }

  // 7. Portal PWA do Estudante / Professor (/portal)
  if (isPortalHost) {
    return rewritePreservingQuery(req, normalizePrefixedPath(pathname, '/portal'));
  }

  // 8. Domínio Raiz da Plataforma (edulink.ao ou localhost)
  if (isRootHost) {
    if (FALLBACK_ROOT_TO_ADMIN && pathname === '/') {
      return rewritePreservingQuery(req, '/admin');
    }
    // Serve a Landing Page pública em src/app/page.tsx (ou rotas raiz da plataforma)
    return nextWithoutSpoofedSiteHost(req);
  }

  // 9. Sites Institucionais Multi-tenant:
  //    - Demonstração instantânea: colegio-esperanca.edulink.ao ou colegio.localhost
  //    - Domínio oficial da escola: colegio-esperanca.edu.ao (ou .co.ao / .com)
  const suffix = pathname === '/' ? '' : pathname;
  return rewritePreservingQuery(req, `/sites/${hostname}${suffix}`, hostname);
}
