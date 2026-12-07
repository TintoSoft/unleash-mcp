import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnleashClient } from './client.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('UnleashClient archiveFeature', () => {
  it('archives the flag through the project feature endpoint', async () => {
    const fetchMock = vi.fn(
      async () =>
        ({
          ok: true,
          status: 202,
          statusText: 'Accepted',
          json: async () => ({}),
          text: async () => '',
        }) as unknown as Response,
    );
    vi.stubGlobal('fetch', fetchMock);
    const client = new UnleashClient('https://unleash.example.com', { Authorization: 'test-pat' });

    await client.archiveFeature('my-project', 'old-banner');

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(
      'https://unleash.example.com/api/admin/projects/my-project/features/old-banner',
    );
    expect(init.method).toBe('DELETE');
  });

  it('does not reach the network in dry-run mode', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const client = new UnleashClient(
      'https://unleash.example.com',
      { Authorization: 'test-pat' },
      true,
    );

    await client.archiveFeature('my-project', 'old-banner');

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
