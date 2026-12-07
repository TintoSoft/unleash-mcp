import { describe, expect, it, vi } from 'vitest';
import type { ServerContext } from '../context.js';
import type { FeatureDetails, UnleashClient } from '../unleash/client.js';
import { archiveFlag } from './archiveFlag.js';

function makeContext(client: Partial<UnleashClient>): ServerContext {
  return {
    config: {
      unleash: {
        baseUrl: 'https://unleash.example.com',
        pat: 'test-pat',
        feedbackUrl: 'https://feedback.example.com',
      },
      server: { dryRun: false, logLevel: 'error', attributionEnabled: true },
    },
    unleashClient: client as UnleashClient,
    feedbackClient: {} as ServerContext['feedbackClient'],
    logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    cache: { projects: null, featureFlags: new Map() },
    getClientInfo: () => undefined,
    notifyProgress: vi.fn(async () => {}),
  };
}

function feature(environments: Array<{ name: string; enabled: boolean }>): FeatureDetails {
  return {
    name: 'old-banner',
    project: 'my-project',
    environments: environments.map(({ name, enabled }) => ({
      name,
      featureName: 'old-banner',
      enabled,
      strategies: [],
    })),
  };
}

describe('archive_flag', () => {
  it('archives the flag in its project', async () => {
    const archiveFeature = vi.fn(async () => {});
    const getFeature = vi.fn(async () => feature([{ name: 'production', enabled: true }]));
    const context = makeContext({ archiveFeature, getFeature });

    const result = await archiveFlag(context, {
      projectId: 'my-project',
      featureName: 'old-banner',
    });

    expect(result.isError).toBeUndefined();
    expect(archiveFeature).toHaveBeenCalledWith('my-project', 'old-banner');
  });

  it('tells which environments had the flag enabled before archiving it', async () => {
    const archiveFeature = vi.fn(async () => {});
    const getFeature = vi.fn(async () =>
      feature([
        { name: 'staging', enabled: false },
        { name: 'production', enabled: true },
      ]),
    );
    const context = makeContext({ archiveFeature, getFeature });

    const result = await archiveFlag(context, {
      projectId: 'my-project',
      featureName: 'old-banner',
    });

    const text = (result.content as Array<{ type: string; text?: string }>)[0].text ?? '';
    expect(text).toContain('Archived "old-banner"');
    expect(text).toContain('Enabled before archiving: production');
    expect(result.structuredContent).toEqual(
      expect.objectContaining({
        featureName: 'old-banner',
        enabledEnvironmentsBeforeArchiving: ['production'],
      }),
    );
  });

  it('does not archive a flag it cannot read', async () => {
    const archiveFeature = vi.fn(async () => {});
    const getFeature = vi.fn(async () => {
      throw new Error('Feature old-banner not found');
    });
    const context = makeContext({ archiveFeature, getFeature });

    const result = await archiveFlag(context, {
      projectId: 'other-project',
      featureName: 'old-banner',
    });

    expect(result.isError).toBe(true);
    expect(archiveFeature).not.toHaveBeenCalled();
  });
});
