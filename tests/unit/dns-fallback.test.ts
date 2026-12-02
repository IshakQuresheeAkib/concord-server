import { describe, expect, it, vi } from 'vitest';
import { ensureSrvDnsServers } from '../../src/db/dns-fallback.js';
import { createLogger } from '../../src/shared/logger.js';

describe('ensureSrvDnsServers', () => {
  const logger = createLogger('silent');
  const srvUri =
    'mongodb+srv://user:pass@cluster0.vuba6ki.mongodb.net/?retryWrites=true';

  it('does nothing for non-SRV mongodb:// URIs', async () => {
    const setServers = vi.fn();
    const resolveSrv = vi.fn();

    await ensureSrvDnsServers('mongodb://127.0.0.1:27017/concordDB', logger, {
      getServers: () => ['127.0.0.1'],
      setServers,
      resolveSrv,
    });

    expect(resolveSrv).not.toHaveBeenCalled();
    expect(setServers).not.toHaveBeenCalled();
  });

  it('does nothing when system DNS already has a non-loopback server', async () => {
    const setServers = vi.fn();
    const resolveSrv = vi.fn();

    await ensureSrvDnsServers(srvUri, logger, {
      getServers: () => ['192.168.0.1'],
      setServers,
      resolveSrv,
    });

    expect(resolveSrv).not.toHaveBeenCalled();
    expect(setServers).not.toHaveBeenCalled();
  });

  it('does nothing when a loopback DNS forwarder resolves SRV cleanly', async () => {
    const setServers = vi.fn();
    const resolveSrv = vi.fn().mockResolvedValue([]);

    await ensureSrvDnsServers(srvUri, logger, {
      getServers: () => ['127.0.0.1'],
      setServers,
      resolveSrv,
    });

    expect(resolveSrv).toHaveBeenCalledWith(
      '_mongodb._tcp.cluster0.vuba6ki.mongodb.net',
    );
    expect(setServers).not.toHaveBeenCalled();
  });

  it('switches to public DNS when loopback DNS refuses SRV queries', async () => {
    const setServers = vi.fn();
    const resolveSrv = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }));

    await ensureSrvDnsServers(srvUri, logger, {
      getServers: () => ['127.0.0.1'],
      setServers,
      resolveSrv,
    });

    expect(setServers).toHaveBeenCalledWith(['1.1.1.1', '8.8.8.8']);
  });
});
