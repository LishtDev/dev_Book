import dns from 'node:dns/promises';
import net from 'node:net';
import * as cheerio from 'cheerio';
import type { UrlMetadataPreview } from '../types/devbook.ts';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
]);

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;

  // 0.0.0.0/8 (this network)
  if (a === 0) return true;
  // 10.0.0.0/8 (private)
  if (a === 10) return true;
  // 100.64.0.0/10 (CGNAT)
  if (a === 100 && b >= 64 && b <= 127) return true;
  // 127.0.0.0/8 (loopback)
  if (a === 127) return true;
  // 169.254.0.0/16 (link-local & cloud metadata)
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12 (private)
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.0.0.0/24, 192.0.2.0/24
  if (a === 192 && b === 0) return true;
  // 192.168.0.0/16 (private)
  if (a === 192 && b === 168) return true;
  // 198.18.0.0/15 (benchmarking)
  if (a === 198 && (b === 18 || b === 19)) return true;
  // 198.51.100.0/24, 203.0.113.0/24 (documentation)
  if ((a === 198 && b === 51) || (a === 203 && b === 0)) return true;
  // 224.0.0.0/4 (multicast) & 240.0.0.0/4 (reserved)
  if (a >= 224) return true;

  return false;
}

function isPrivateOrReservedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    return isPrivateOrReservedIpv4(ip);
  }
  if (version === 6) {
    const normalized = ip.toLowerCase();
    if (normalized === '::' || normalized === '::1') return true;
    // IPv4-mapped IPv6 addresses
    if (normalized.startsWith('::ffff:')) {
      const mapped = normalized.slice('::ffff:'.length);
      if (net.isIP(mapped) === 4) {
        return isPrivateOrReservedIpv4(mapped);
      }
      return true;
    }
    // Unique local (fc00::/7) and link-local (fe80::/10) and multicast (ff00::/8)
    if (
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe8') ||
      normalized.startsWith('fe9') ||
      normalized.startsWith('fea') ||
      normalized.startsWith('feb') ||
      normalized.startsWith('ff')
    ) {
      return true;
    }
    return false;
  }
  return true;
}

async function assertSafeUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('URL invalide.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Seuls les protocoles HTTP et HTTPS sont autorisés.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Les identifiants intégrés dans l’URL sont interdits.');
  }

  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    throw new Error('Port non autorisé pour la récupération d’aperçu.');
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (!hostname) {
    throw new Error('Nom d’hôte invalide.');
  }

  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname.endsWith('.localhost')
  ) {
    throw new Error('Destination interne ou réservée non autorisée.');
  }

  if (net.isIP(hostname) !== 0) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('Adresse IP privée ou réservée interdite.');
    }
    return parsed;
  }

  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await dns.lookup(hostname, { all: true });
  } catch {
    throw new Error('Impossible de résoudre le nom de domaine.');
  }

  if (!addresses.length) {
    throw new Error('Aucune adresse IP résolue pour ce domaine.');
  }

  for (const entry of addresses) {
    if (isPrivateOrReservedIp(entry.address)) {
      throw new Error('Destination réseau privée ou réservée bloquée.');
    }
  }

  return parsed;
}

function resolvePublicHttpUrl(candidate: string | undefined, baseUrl: string): string | null {
  if (!candidate) return null;
  const trimmed = candidate.trim();
  if (!trimmed) return null;
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return null;
    }
    const host = resolved.hostname.toLowerCase();
    if (
      BLOCKED_HOSTNAMES.has(host) ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      (net.isIP(host) !== 0 && isPrivateOrReservedIp(host))
    ) {
      return null;
    }
    return resolved.toString();
  } catch {
    return null;
  }
}

async function readLimitedText(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    return '';
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      chunks.push(value.subarray(0, value.byteLength - (total - maxBytes)));
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }

  const decoder = new TextDecoder('utf-8', { fatal: false });
  return chunks.map((chunk) => decoder.decode(chunk, { stream: true })).join('') + decoder.decode();
}

export async function fetchSafeUrlMetadata(rawUrl: string): Promise<UrlMetadataPreview> {
  // First validate strictly against SSRF rules (throws 400-level validation error if blocked)
  let currentUrl = await assertSafeUrl(rawUrl);

  const fallbackTitle = currentUrl.hostname.replace(/^www\./, '');

  try {
    let response: Response | null = null;

    for (let hop = 0; hop <= 3; hop++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5500);

      try {
        response = await fetch(currentUrl.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': 'DevBookPreviewBot/1.0 (+https://devbook.app)',
            Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
            'Accept-Language': 'fr,en;q=0.8',
          },
        });
      } finally {
        clearTimeout(timer);
      }

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) break;
        const nextUrl = new URL(location, currentUrl.toString());
        currentUrl = await assertSafeUrl(nextUrl.toString());
        continue;
      }

      break;
    }

    if (!response || !response.ok) {
      return {
        url: currentUrl.toString(),
        title: fallbackTitle,
        description: '',
        imageUrl: null,
        faviconUrl: null,
        fetchedSuccessfully: false,
        warning:
          'Ce site n’autorise pas la lecture automatique de son aperçu. Tu peux saisir les informations manuellement.',
      };
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
      return {
        url: currentUrl.toString(),
        title: fallbackTitle,
        description: '',
        imageUrl: null,
        faviconUrl: null,
        fetchedSuccessfully: false,
        warning:
          'Le lien ne pointe pas vers une page HTML standard. Tu peux compléter le titre et la description manuellement.',
      };
    }

    const html = await readLimitedText(response, 1024 * 1024);
    const $ = cheerio.load(html);

    const ogTitle = $('meta[property="og:title"]').attr('content')?.trim();
    const twitterTitle = $('meta[name="twitter:title"]').attr('content')?.trim();
    const docTitle = $('title').first().text().trim();
    const title = (ogTitle || twitterTitle || docTitle || fallbackTitle).slice(0, 120);

    const ogDesc = $('meta[property="og:description"]').attr('content')?.trim();
    const twitterDesc = $('meta[name="twitter:description"]').attr('content')?.trim();
    const metaDesc = $('meta[name="description"]').attr('content')?.trim();
    const description = (ogDesc || twitterDesc || metaDesc || '').slice(0, 320);

    const ogImage =
      $('meta[property="og:image"]').attr('content') ||
      $('meta[property="og:image:secure_url"]').attr('content') ||
      $('meta[name="twitter:image"]').attr('content');
    const imageUrl = resolvePublicHttpUrl(ogImage, currentUrl.toString());

    const iconHref =
      $('link[rel="icon"]').attr('href') ||
      $('link[rel="shortcut icon"]').attr('href') ||
      $('link[rel="apple-touch-icon"]').attr('href') ||
      '/favicon.ico';
    const faviconUrl = resolvePublicHttpUrl(iconHref, currentUrl.toString());

    return {
      url: currentUrl.toString(),
      title,
      description,
      imageUrl,
      faviconUrl,
      fetchedSuccessfully: true,
    };
  } catch (error) {
    if (error instanceof Error && (
      error.message.includes('interdit') ||
      error.message.includes('autorisée') ||
      error.message.includes('bloquée') ||
      error.message.includes('invalide')
    )) {
      throw error;
    }

    return {
      url: currentUrl.toString(),
      title: fallbackTitle,
      description: '',
      imageUrl: null,
      faviconUrl: null,
      fetchedSuccessfully: false,
      warning:
        'Impossible de récupérer les métadonnées automatiquement (délai dépassé ou accès restreint). Complète les champs manuellement.',
    };
  }
}
