import dns from 'node:dns';
import type { AppLogger } from '../shared/logger.js';

export interface DnsResolverDeps {
  getServers: () => string[];
  setServers: (servers: readonly string[]) => void;
  resolveSrv: (hostname: string) => Promise<unknown>;
}

const FALLBACK_PUBLIC_DNS = ['1.1.1.1', '8.8.8.8'] as const;

function isLoopbackDnsOnly(servers: string[]): boolean {
  return (
    servers.length > 0 &&
    servers.every((server) => server === '127.0.0.1' || server === '::1')
  );
}

function getDnsErrorCode(err: unknown): string | undefined {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const code = (err as { code?: unknown }).code;
    return typeof code === 'string' ? code : undefined;
  }
  return undefined;
}

/**
 * Falls back to public DNS when Node's c-ares resolver defaults to loopback and refuses SRV lookups.
 */
export async function ensureSrvDnsServers(
  uri: string,
  logger: AppLogger,
  deps: DnsResolverDeps = {
    getServers: () => dns.getServers(),
    setServers: (servers) => {
      dns.setServers(servers);
    },
    resolveSrv: (hostname) => dns.promises.resolveSrv(hostname),
  },
): Promise<void> {
  if (!uri.startsWith('mongodb+srv://')) {
    return;
  }

  const servers = deps.getServers();
  if (!isLoopbackDnsOnly(servers)) {
    return;
  }

  const hostname = new URL(uri.replace('mongodb+srv://', 'https://')).hostname;
  const srvHost = `_mongodb._tcp.${hostname}`;

  try {
    await deps.resolveSrv(srvHost);
  } catch (err) {
    const code = getDnsErrorCode(err);
    if (code === 'ECONNREFUSED' || code === 'ETIMEOUT') {
      logger.warn(
        { servers, fallbackServers: FALLBACK_PUBLIC_DNS, code },
        'loopback DNS refused SRV lookup, switching Node resolver to public DNS',
      );
      deps.setServers([...FALLBACK_PUBLIC_DNS]);
    }
  }
}
