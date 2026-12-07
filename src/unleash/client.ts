import { CustomError } from '../utils/errors.js';
import { VERSION } from '../version.js';
import { buildClientAttribution, type ClientInfo } from './attribution.js';

/**
 * Feature flag types supported by Unleash.
 * See: https://docs.getunleash.io/reference/feature-toggle-types
 */
export type FeatureFlagType =
  | 'release'
  | 'experiment'
  | 'operational'
  | 'kill-switch'
  | 'permission';

/**
 * A tag attached to a feature flag. Organizations use tags to carry ownership
 * and governance metadata.
 * See: https://docs.getunleash.io/reference/tags
 */
export interface FeatureTag {
  type: string;
  value: string;
  color?: string | null;
}

/**
 * Request payload for creating a feature flag.
 */
export interface CreateFeatureFlagRequest {
  name: string;
  type: FeatureFlagType;
  description: string;
  impressionData?: boolean;
  tags?: FeatureTag[];
}

/**
 * Response from the Unleash API when creating a feature flag.
 */
export interface CreateFeatureFlagResponse {
  name: string;
  type: FeatureFlagType;
  description: string;
  project: string;
  createdAt: string;
  archived: boolean;
  impressionData: boolean;
  tags?: FeatureTag[];
}

export interface UnleashProjectSummary {
  id: string;
  name: string;
  description?: string;
  mode?: string;
  createdAt: string;
  url: string;
}

export interface FeatureFlagSummary {
  name: string;
  description?: string;
  project: string;
  type?: FeatureFlagType;
  archived?: boolean;
  impressionData?: boolean;
  createdAt?: string;
  /** Only present when the Unleash listing endpoint returns tags for the flag. */
  tags?: FeatureTag[];
  url: string;
}

export interface StrategyVariantPayload {
  type: 'json' | 'csv' | 'string' | 'number';
  value: string;
}

export interface StrategyVariant {
  name: string;
  weight: number;
  weightType?: 'variable' | 'fix';
  stickiness?: string;
  payload?: StrategyVariantPayload;
  [key: string]: unknown;
}

/**
 * Operators available for strategy constraints.
 * See: https://docs.getunleash.io/reference/activation-strategies#constraints
 */
export type StrategyConstraintOperator =
  | 'IN'
  | 'NOT_IN'
  | 'STR_CONTAINS'
  | 'STR_STARTS_WITH'
  | 'STR_ENDS_WITH'
  | 'NUM_EQ'
  | 'NUM_GT'
  | 'NUM_GTE'
  | 'NUM_LT'
  | 'NUM_LTE'
  | 'DATE_AFTER'
  | 'DATE_BEFORE'
  | 'SEMVER_EQ'
  | 'SEMVER_GT'
  | 'SEMVER_GTE'
  | 'SEMVER_LT'
  | 'SEMVER_LTE'
  | 'REGEX';

/**
 * A constraint that narrows when a strategy applies, e.g. only enable a flag
 * for clients whose `webVersion` is at least a given release.
 */
export interface StrategyConstraint {
  contextName: string;
  operator: StrategyConstraintOperator;
  /** Single-value operators (NUM_*, DATE_*, SEMVER_*) use this. */
  value?: string;
  /** Multi-value operators (IN, NOT_IN, STR_*) use this. */
  values?: string[];
  inverted?: boolean;
  caseInsensitive?: boolean;
}

export interface SetFlagRolloutOptions {
  rolloutPercentage: number;
  groupId?: string;
  stickiness?: string;
  title?: string;
  disabled?: boolean;
  variants?: StrategyVariant[];
  constraints?: StrategyConstraint[];
}

export interface SetRemoteAddressOptions {
  /** IP addresses or CIDR ranges, e.g. `10.0.0.0/22`. */
  ips: string[];
  title?: string;
  disabled?: boolean;
  constraints?: StrategyConstraint[];
}

/**
 * Fields that can be changed on an existing strategy. Anything omitted keeps
 * its current value.
 */
export interface UpdateFeatureStrategyOptions {
  rolloutPercentage?: number;
  groupId?: string;
  stickiness?: string;
  title?: string;
  disabled?: boolean;
  variants?: StrategyVariant[];
  constraints?: StrategyConstraint[];
}

export interface FeatureStrategy {
  id: string;
  name: string;
  title?: string | null;
  disabled?: boolean | null;
  featureName?: string;
  sortOrder?: number;
  segments?: number[];
  constraints?: StrategyConstraint[];
  variants?: StrategyVariant[];
  parameters: Record<string, string>;
}

export interface FeatureEnvironment {
  name: string;
  enabled: boolean;
  environment?: string;
  type?: string;
  featureName?: string;
  sortOrder?: number;
  variantCount?: number;
  strategies?: FeatureStrategy[];
  variants?: StrategyVariant[];
  lastSeenAt?: string | null;
  hasStrategies?: boolean;
  hasEnabledStrategies?: boolean;
}

export interface FeatureDetails {
  name: string;
  description?: string | null;
  project?: string;
  type?: FeatureFlagType | string;
  archived?: boolean;
  enabled?: boolean;
  stale?: boolean;
  favorite?: boolean;
  impressionData?: boolean;
  createdAt?: string | null;
  archivedAt?: string | null;
  environments?: FeatureEnvironment[];
  tags?: Array<{ type?: string; value?: string }>;
  links?: Array<{ id: string; url: string; title?: string | null }>;
  [key: string]: unknown;
}

/** A single entry of the Unleash event log. */
export interface FeatureEvent {
  id?: number;
  createdAt?: string;
  type?: string;
  createdBy?: string;
  createdByUserId?: number;
  environment?: string;
  project?: string;
  featureName?: string;
  /** Human-readable event name rendered by Unleash, e.g. "Flag enabled". */
  label?: string;
  /** Markdown narration rendered by Unleash: who did what, where. */
  summary?: string;
  data?: Record<string, unknown> | null;
  preData?: Record<string, unknown> | null;
  tags?: Array<{ type?: string; value?: string }>;
  [key: string]: unknown;
}

/**
 * Filters of GET /api/admin/search/events. Unleash expects the `IS:` operator
 * prefix on these query parameters; callers pass plain values and the client
 * adds it.
 */
export interface SearchEventsOptions {
  feature?: string;
  project?: string;
  environment?: string;
  type?: string;
  /** yyyy-MM-dd */
  from?: string;
  /** yyyy-MM-dd */
  to?: string;
  offset?: number;
  limit?: number;
}

/** Response of GET /api/admin/search/events. */
export interface SearchEventsResponse {
  events: FeatureEvent[];
  total?: number;
}

function clampRollout(rolloutPercentage: number): number {
  return Math.min(100, Math.max(0, rolloutPercentage));
}

/**
 * Minimal Unleash Admin API client focused on feature flag creation.
 * Uses native fetch (Node 18+) for HTTP requests.
 */
export class UnleashClient {
  private readonly baseUrl: string;
  private readonly authHeaders: Record<string, string>;
  private readonly dryRun: boolean;
  private readonly getClientInfo?: () => ClientInfo | undefined;
  private readonly attributionEnabled: boolean;

  constructor(
    baseUrl: string,
    authHeaders: Record<string, string>,
    dryRun: boolean = false,
    getClientInfo?: () => ClientInfo | undefined,
    attributionEnabled: boolean = true,
  ) {
    // Ensure baseUrl doesn't have trailing slash
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.authHeaders = authHeaders;
    this.dryRun = dryRun;
    this.getClientInfo = getClientInfo;
    this.attributionEnabled = attributionEnabled;
  }

  /**
   * Create a feature flag in the specified project.
   * Endpoint: POST /api/admin/projects/{projectId}/features
   *
   * @param projectId - The project ID where the flag will be created
   * @param request - Feature flag details
   * @returns The created feature flag response
   * @throws CustomError if the request fails
   */
  async createFeatureFlag(
    projectId: string,
    request: CreateFeatureFlagRequest,
  ): Promise<CreateFeatureFlagResponse> {
    if (this.dryRun) {
      // In dry-run mode, return a mock response
      return {
        name: request.name,
        type: request.type,
        description: request.description,
        project: projectId,
        createdAt: new Date().toISOString(),
        archived: false,
        impressionData: request.impressionData ?? false,
        tags: request.tags ?? [],
      };
    }

    return this.requestJson<CreateFeatureFlagResponse>(
      `/api/admin/projects/${encodeURIComponent(projectId)}/features`,
      {
        method: 'POST',
        body: JSON.stringify(request),
      },
      {
        errorMessage: 'Failed to create feature flag',
      },
    );
  }

  /**
   * Attach a tag to a feature flag.
   * Endpoint: POST /api/admin/features/{featureName}/tags
   *
   * Tags are managed outside the project scope in the Admin API, so this
   * endpoint takes only the feature name.
   * See: https://docs.getunleash.io/reference/api/unleash/add-tag
   */
  async addFeatureTag(featureName: string, tag: FeatureTag): Promise<FeatureTag> {
    if (this.dryRun) {
      return tag;
    }

    return this.requestJson<FeatureTag>(
      `/api/admin/features/${encodeURIComponent(featureName)}/tags`,
      {
        method: 'POST',
        body: JSON.stringify(tag),
      },
      {
        errorMessage: `Failed to add tag ${tag.type}:${tag.value} to feature ${featureName}`,
        networkErrorMessage: `Failed to connect to Unleash API while tagging feature ${featureName}`,
      },
    );
  }

  /**
   * Add and/or remove tags on an existing feature flag in one call.
   * Endpoint: PUT /api/admin/features/{featureName}/tags
   *
   * Unleash applies `addedTags` first and `removedTags` afterwards, and both
   * lists are mandatory — the omitted side is sent as an empty array.
   * See: https://docs.getunleash.io/reference/api/unleash/update-tags
   */
  async updateFeatureTags(
    featureName: string,
    updates: { addedTags?: FeatureTag[]; removedTags?: FeatureTag[] },
  ): Promise<FeatureTag[]> {
    const addedTags = updates.addedTags ?? [];
    const removedTags = updates.removedTags ?? [];

    if (this.dryRun) {
      return addedTags;
    }

    const response = await this.requestJson<{ version?: number; tags?: FeatureTag[] }>(
      `/api/admin/features/${encodeURIComponent(featureName)}/tags`,
      {
        method: 'PUT',
        body: JSON.stringify({ addedTags, removedTags }),
      },
      {
        errorMessage: `Failed to update tags on feature ${featureName}`,
        networkErrorMessage: `Failed to connect to Unleash API while updating tags on feature ${featureName}`,
      },
    );

    return response.tags ?? [];
  }

  async listProjects(): Promise<UnleashProjectSummary[]> {
    if (this.dryRun) {
      return [
        {
          id: 'default',
          name: 'Default (dry run)',
          description:
            'Dry-run mode placeholder. Set UNLEASH_BASE_URL and UNLEASH_PAT to fetch real projects.',
          createdAt: new Date().toISOString(),
          url: `${this.baseUrl}/projects/default`,
        },
      ];
    }

    const data = await this.requestJson<{
      projects?: Array<{
        id?: string;
        name?: string;
        description?: string;
        mode?: string;
        createdAt?: string;
        url?: string;
      }>;
    }>(
      '/api/admin/projects',
      { method: 'GET' },
      {
        errorMessage: 'Failed to list projects',
        networkErrorMessage: 'Failed to connect to Unleash API while listing projects',
      },
    );

    if (!Array.isArray(data.projects)) {
      return [];
    }

    return data.projects.map((project) => {
      const id = project.id ?? project.name ?? 'unknown-project';
      return {
        id,
        name: project.name ?? project.id ?? 'Unnamed project',
        description: project.description,
        mode: project.mode,
        createdAt: project.createdAt ?? new Date(0).toISOString(),
        url: project.url ?? `${this.baseUrl}/projects/${encodeURIComponent(id)}`,
      };
    });
  }

  async listFeatureFlags(
    projectId: string,
    options: { archived?: boolean } = {},
  ): Promise<FeatureFlagSummary[]> {
    const archived = options.archived === true;

    if (this.dryRun) {
      if (archived) {
        return [
          {
            name: 'dry-run-placeholder-archived-flag',
            description:
              'Dry-run mode placeholder for an archived flag. Set UNLEASH_BASE_URL and UNLEASH_PAT to fetch real archived flags.',
            project: projectId,
            type: 'release',
            archived: true,
            impressionData: false,
            url: `${this.baseUrl}/projects/${encodeURIComponent(projectId)}/features/dry-run-placeholder-archived-flag`,
          },
        ];
      }
      return [
        {
          name: 'dry-run-placeholder-flag',
          description:
            'Dry-run mode placeholder. Set UNLEASH_BASE_URL and UNLEASH_PAT to fetch real feature flags.',
          project: projectId,
          type: 'release',
          archived: false,
          impressionData: false,
          url: `${this.baseUrl}/projects/${encodeURIComponent(projectId)}/features/dry-run-placeholder-flag`,
        },
      ];
    }

    return archived
      ? this.fetchArchivedProjectFeatureFlags(projectId)
      : this.fetchProjectFeatureFlags(projectId);
  }

  async setFlexibleRolloutStrategy(
    projectId: string,
    featureName: string,
    environment: string,
    options: SetFlagRolloutOptions,
  ): Promise<FeatureStrategy> {
    const rollout = clampRollout(options.rolloutPercentage);
    const parameters: Record<string, string> = {
      rollout: rollout.toString(),
      groupId: options.groupId ?? featureName,
      stickiness: options.stickiness ?? 'default',
    };

    const payload = {
      name: 'flexibleRollout',
      title: options.title,
      disabled: options.disabled,
      parameters,
      ...(options.variants && options.variants.length > 0 ? { variants: options.variants } : {}),
      ...(options.constraints ? { constraints: options.constraints } : {}),
    };

    if (this.dryRun) {
      return {
        id: 'dry-run-strategy',
        name: payload.name,
        title: payload.title ?? null,
        disabled: payload.disabled ?? false,
        featureName,
        parameters,
        variants: payload.variants ?? [],
        constraints: payload.constraints ?? [],
      };
    }

    return this.requestJson<FeatureStrategy>(
      `/api/admin/projects/${encodeURIComponent(projectId)}/features/${encodeURIComponent(featureName)}/environments/${encodeURIComponent(environment)}/strategies`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      {
        errorMessage: `Failed to configure flexibleRollout strategy for feature ${featureName} in ${environment}`,
        networkErrorMessage: `Failed to connect to Unleash API while configuring strategy for feature ${featureName}`,
      },
    );
  }

  /**
   * Add a native remoteAddress strategy. Unleash matches each entry as an exact
   * IP or as a CIDR range, so `10.0.0.0/22` covers 10.0.0.0 to 10.0.3.255.
   */
  async setRemoteAddressStrategy(
    projectId: string,
    featureName: string,
    environment: string,
    options: SetRemoteAddressOptions,
  ): Promise<FeatureStrategy> {
    const parameters: Record<string, string> = { IPs: options.ips.join(',') };

    const payload = {
      name: 'remoteAddress',
      title: options.title,
      disabled: options.disabled,
      parameters,
      ...(options.constraints ? { constraints: options.constraints } : {}),
    };

    if (this.dryRun) {
      return {
        id: 'dry-run-strategy',
        name: payload.name,
        title: payload.title ?? null,
        disabled: payload.disabled ?? false,
        featureName,
        parameters,
        constraints: payload.constraints ?? [],
      };
    }

    return this.requestJson<FeatureStrategy>(
      `/api/admin/projects/${encodeURIComponent(projectId)}/features/${encodeURIComponent(featureName)}/environments/${encodeURIComponent(environment)}/strategies`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      {
        errorMessage: `Failed to configure remoteAddress strategy for feature ${featureName} in ${environment}`,
        networkErrorMessage: `Failed to connect to Unleash API while configuring strategy for feature ${featureName}`,
      },
    );
  }

  /**
   * Update an existing strategy in place.
   * Endpoint: PUT /api/admin/projects/{projectId}/features/{featureName}/environments/{environment}/strategies/{strategyId}
   *
   * The endpoint replaces the whole strategy, so the current configuration is
   * read first and merged with the requested changes. Without that merge, an
   * update that only touches constraints would wipe the rollout parameters.
   */
  async updateFeatureStrategy(
    projectId: string,
    featureName: string,
    environment: string,
    strategyId: string,
    updates: UpdateFeatureStrategyOptions,
  ): Promise<FeatureStrategy> {
    if (this.dryRun) {
      return {
        id: strategyId,
        name: 'flexibleRollout',
        title: updates.title ?? null,
        disabled: updates.disabled ?? false,
        featureName,
        parameters: {
          ...(updates.rolloutPercentage !== undefined
            ? { rollout: clampRollout(updates.rolloutPercentage).toString() }
            : {}),
          ...(updates.groupId !== undefined ? { groupId: updates.groupId } : {}),
          ...(updates.stickiness !== undefined ? { stickiness: updates.stickiness } : {}),
        },
        constraints: updates.constraints ?? [],
        variants: updates.variants ?? [],
      };
    }

    const current = await this.findFeatureStrategy(projectId, featureName, environment, strategyId);

    const parameters = { ...current.parameters };
    if (updates.rolloutPercentage !== undefined) {
      parameters.rollout = clampRollout(updates.rolloutPercentage).toString();
    }
    if (updates.groupId !== undefined) {
      parameters.groupId = updates.groupId;
    }
    if (updates.stickiness !== undefined) {
      parameters.stickiness = updates.stickiness;
    }

    const payload = {
      name: current.name,
      title: updates.title ?? current.title,
      disabled: updates.disabled ?? current.disabled,
      parameters,
      constraints: updates.constraints ?? current.constraints ?? [],
      variants: updates.variants ?? current.variants ?? [],
      ...(current.segments ? { segments: current.segments } : {}),
    };

    return this.requestJson<FeatureStrategy>(
      `/api/admin/projects/${encodeURIComponent(projectId)}/features/${encodeURIComponent(featureName)}/environments/${encodeURIComponent(environment)}/strategies/${encodeURIComponent(strategyId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      {
        errorMessage: `Failed to update strategy ${strategyId} for feature ${featureName} in ${environment}`,
        networkErrorMessage: `Failed to connect to Unleash API while updating strategy ${strategyId} for feature ${featureName}`,
      },
    );
  }

  private async findFeatureStrategy(
    projectId: string,
    featureName: string,
    environment: string,
    strategyId: string,
  ): Promise<FeatureStrategy> {
    const feature = await this.getFeature(projectId, featureName);
    const target = (feature.environments ?? []).find(
      (candidate) =>
        (candidate.environment ?? candidate.name).toLowerCase() === environment.toLowerCase(),
    );
    const strategy = target?.strategies?.find((candidate) => candidate.id === strategyId);

    if (!strategy) {
      throw new CustomError(
        'STRATEGY_NOT_FOUND',
        `Strategy ${strategyId} was not found in environment ${environment} for feature ${featureName}`,
        'Use get_flag_state to list the strategy IDs configured for this feature.',
      );
    }

    return strategy;
  }

  async getFeature(projectId: string, featureName: string): Promise<FeatureDetails> {
    if (this.dryRun) {
      return {
        name: featureName,
        project: projectId,
        type: 'release',
        description: `Dry-run feature summary for ${featureName}`,
        enabled: false,
        archived: false,
        impressionData: false,
        stale: false,
        createdAt: new Date().toISOString(),
        environments: [
          {
            name: 'development',
            environment: 'development',
            featureName,
            enabled: false,
            strategies: [],
            variants: [],
            hasStrategies: false,
            hasEnabledStrategies: false,
          },
        ],
      };
    }

    return this.requestJson<FeatureDetails>(
      `/api/admin/projects/${encodeURIComponent(projectId)}/features/${encodeURIComponent(featureName)}`,
      {
        method: 'GET',
      },
      {
        errorMessage: `Failed to fetch feature ${featureName} in project ${projectId}`,
        networkErrorMessage: `Failed to connect to Unleash API while fetching feature ${featureName}`,
      },
    );
  }

  /**
   * Search the Unleash event log: the audit trail the UI shows under a flag.
   * Filtering, pagination and the total are all done by Unleash through
   * GET /api/admin/search/events, so nothing is filtered client side.
   */
  async searchEvents(options: SearchEventsOptions = {}): Promise<SearchEventsResponse> {
    if (this.dryRun) {
      return {
        total: 1,
        events: [
          {
            id: 1,
            type: 'feature-environment-enabled',
            label: 'Flag enabled',
            createdBy: 'dry-run@example.com',
            createdAt: new Date().toISOString(),
            environment: options.environment ?? 'development',
            featureName: options.feature,
          },
        ],
      };
    }

    const params = new URLSearchParams();
    // Unleash validates these against `^(IS):<value>$`.
    for (const [key, value] of [
      ['feature', options.feature],
      ['project', options.project],
      ['environment', options.environment],
      ['type', options.type],
      ['from', options.from],
      ['to', options.to],
    ] as const) {
      if (value) params.set(key, `IS:${value}`);
    }
    if (options.offset !== undefined) params.set('offset', String(options.offset));
    if (options.limit !== undefined) params.set('limit', String(options.limit));

    const query = params.toString();

    return this.requestJson<SearchEventsResponse>(
      `/api/admin/search/events${query ? `?${query}` : ''}`,
      {
        method: 'GET',
      },
      {
        errorMessage: 'Failed to search the Unleash event log',
        networkErrorMessage: 'Failed to connect to Unleash API while searching the event log',
      },
    );
  }

  async deleteFeatureStrategy(
    projectId: string,
    featureName: string,
    environment: string,
    strategyId: string,
  ): Promise<void> {
    if (this.dryRun) {
      return;
    }

    const path = `/api/admin/projects/${encodeURIComponent(projectId)}/features/${encodeURIComponent(featureName)}/environments/${encodeURIComponent(environment)}/strategies/${encodeURIComponent(strategyId)}`;
    const url = `${this.baseUrl}${path.startsWith('/') ? '' : '/'}${path}`;
    const headers = this.buildRequestHeaders();

    try {
      const response = await fetch(url, {
        method: 'DELETE',
        headers,
      });

      if (!response.ok) {
        const rawBody = await response.text();
        let message = `Failed to delete strategy ${strategyId} from feature ${featureName} in ${environment}: ${response.status} ${response.statusText}`;

        try {
          const parsed = JSON.parse(rawBody) as {
            message?: string;
            details?: Array<{ message?: string }>;
          };

          if (parsed.message) {
            message = parsed.message;
          } else if (parsed.details && Array.isArray(parsed.details)) {
            const detailMessages = parsed.details
              .map((detail) => detail.message)
              .filter((detail): detail is string => Boolean(detail));

            if (detailMessages.length > 0) {
              message = detailMessages.join(', ');
            }
          }
        } catch {
          if (rawBody && rawBody.length < 200) {
            message += `: ${rawBody}`;
          }
        }

        throw new CustomError(`HTTP_${response.status}`, message);
      }
    } catch (error) {
      if (error instanceof CustomError) {
        throw error;
      }

      if (error instanceof TypeError && error.message.includes('fetch')) {
        const hint = `Check that UNLEASH_BASE_URL (${this.baseUrl}) is reachable.`;

        throw new CustomError(
          'NETWORK_ERROR',
          `Failed to connect to Unleash API while deleting strategy for feature ${featureName}`,
          hint,
        );
      }

      throw error;
    }
  }

  async completeFeature(
    projectId: string,
    featureName: string,
    completion: { status: 'kept' | 'discarded'; statusValue?: string },
  ): Promise<void> {
    if (this.dryRun) {
      return;
    }

    const path = `/api/admin/projects/${encodeURIComponent(projectId)}/features/${encodeURIComponent(featureName)}/lifecycle/complete`;

    await this.request(
      path,
      {
        method: 'POST',
        body: JSON.stringify(completion),
      },
      {
        errorMessage: `Failed to mark feature ${featureName} as completed`,
        networkErrorMessage: `Failed to connect to Unleash API while completing feature ${featureName}`,
      },
    );
  }

  /**
   * Archive a feature flag. Unleash stops sending it to SDKs, which then
   * evaluate it as off. It can be revived from the Unleash UI.
   */
  async archiveFeature(projectId: string, featureName: string): Promise<void> {
    if (this.dryRun) {
      return;
    }

    const path = `/api/admin/projects/${encodeURIComponent(projectId)}/features/${encodeURIComponent(featureName)}`;

    await this.request(
      path,
      {
        method: 'DELETE',
      },
      {
        errorMessage: `Failed to archive feature ${featureName}`,
        networkErrorMessage: `Failed to connect to Unleash API while archiving feature ${featureName}`,
      },
    );
  }

  async toggleFeatureEnvironment(
    projectId: string,
    featureName: string,
    environment: string,
    enabled: boolean,
  ): Promise<void> {
    if (this.dryRun) {
      return;
    }

    const path = `/api/admin/projects/${encodeURIComponent(projectId)}/features/${encodeURIComponent(featureName)}/environments/${encodeURIComponent(environment)}/${enabled ? 'on' : 'off'}`;

    await this.request(
      path,
      {
        method: 'POST',
      },
      {
        errorMessage: `Failed to turn ${enabled ? 'on' : 'off'} feature ${featureName} in ${environment}`,
        networkErrorMessage: `Failed to connect to Unleash API while toggling feature ${featureName}`,
      },
    );
  }

  private async fetchProjectFeatureFlags(projectId: string): Promise<FeatureFlagSummary[]> {
    const data = await this.requestJson<{
      features?: Array<{
        name?: string;
        description?: string;
        type?: FeatureFlagType;
        archived?: boolean;
        impressionData?: boolean;
        createdAt?: string;
        project?: string;
        tags?: FeatureTag[];
      }>;
    }>(
      `/api/admin/projects/${encodeURIComponent(projectId)}/features`,
      { method: 'GET' },
      {
        errorMessage: `Failed to list feature flags for project ${projectId}`,
        networkErrorMessage: `Failed to connect to Unleash API while listing flags for project ${projectId}`,
      },
    );

    return (data.features ?? [])
      .filter((f) => f.name)
      .map((feature) => {
        const name = feature.name as string;
        const project = feature.project ?? projectId;
        return {
          name,
          description: feature.description,
          project,
          type: feature.type,
          archived: feature.archived,
          impressionData: feature.impressionData,
          createdAt: feature.createdAt,
          tags: feature.tags,
          url: `${this.baseUrl}/projects/${encodeURIComponent(project)}/features/${encodeURIComponent(name)}`,
        };
      });
  }

  /**
   * Fetch archived feature flags for a project.
   *
   * The project-features endpoint (`/api/admin/projects/{id}/features`) returns
   * only non-archived flags — its controller doesn't extract the `archived` query
   * parameter. Archived flags must be fetched via the search endpoint, which
   * accepts the Unleash search syntax (`archived=IS:true`).
   */
  private async fetchArchivedProjectFeatureFlags(projectId: string): Promise<FeatureFlagSummary[]> {
    const params = new URLSearchParams({
      project: `IS:${projectId}`,
      archived: 'IS:true',
    });

    const data = await this.requestJson<{
      features?: Array<{
        name?: string;
        description?: string;
        type?: FeatureFlagType;
        archived?: boolean;
        impressionData?: boolean;
        createdAt?: string;
        project?: string;
        tags?: FeatureTag[];
      }>;
    }>(
      `/api/admin/search/features?${params.toString()}`,
      { method: 'GET' },
      {
        errorMessage: `Failed to list archived feature flags for project ${projectId}`,
        networkErrorMessage: `Failed to connect to Unleash API while listing archived flags for project ${projectId}`,
      },
    );

    return (data.features ?? [])
      .filter((f) => f.name)
      .map((feature) => {
        const name = feature.name as string;
        const project = feature.project ?? projectId;
        return {
          name,
          description: feature.description,
          project,
          type: feature.type,
          // The search endpoint may not always set `archived: true` explicitly
          // since the filter already narrowed the result set — assert it here.
          archived: true,
          impressionData: feature.impressionData,
          createdAt: feature.createdAt,
          tags: feature.tags,
          url: `${this.baseUrl}/projects/${encodeURIComponent(project)}/features/${encodeURIComponent(name)}`,
        };
      });
  }

  /**
   * Validate that a project exists (placeholder for future use).
   * Not implemented yet, but reserved for validation logic.
   */
  async validateProject(_projectId: string): Promise<boolean> {
    // TODO: Implement project validation if needed
    // For now, we'll rely on the create endpoint to fail if project doesn't exist
    return true;
  }

  /**
   * Build default headers for outbound Unleash Admin API calls.
   * Adds identity metadata so Unleash can attribute MCP traffic.
   */
  private buildRequestHeaders(): Record<string, string> {
    let attribution = '';
    try {
      const info = this.attributionEnabled ? this.getClientInfo?.() : undefined;
      attribution = buildClientAttribution(info, this.attributionEnabled);
    } catch {
      attribution = '';
    }

    const userAgent = attribution
      ? `unleash-mcp/${VERSION} (MCP Server; ${attribution})`
      : `unleash-mcp/${VERSION} (MCP Server)`;

    return {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...this.authHeaders,
      'X-Unleash-AppName': 'unleash-mcp',
      'User-Agent': userAgent,
    };
  }

  private async requestJson<T>(
    path: string,
    init: RequestInit,
    options: {
      errorMessage: string;
      networkErrorMessage?: string;
    },
  ): Promise<T> {
    const url = `${this.baseUrl}${path.startsWith('/') ? '' : '/'}${path}`;
    const headers = {
      ...this.buildRequestHeaders(),
      ...(init.headers ? (init.headers as Record<string, string>) : {}),
    };

    try {
      const response = await fetch(url, {
        ...init,
        headers,
      });

      if (!response.ok) {
        const rawBody = await response.text();
        let message = `${options.errorMessage}: ${response.status} ${response.statusText}`;

        try {
          const parsed = JSON.parse(rawBody) as {
            message?: string;
            details?: Array<{ message?: string }>;
          };

          if (parsed.message) {
            message = parsed.message;
          } else if (parsed.details && Array.isArray(parsed.details)) {
            const detailMessages = parsed.details
              .map((detail) => detail.message)
              .filter((detail): detail is string => Boolean(detail));

            if (detailMessages.length > 0) {
              message = detailMessages.join(', ');
            }
          }
        } catch {
          if (rawBody && rawBody.length < 200) {
            message += `: ${rawBody}`;
          }
        }

        throw new CustomError(`HTTP_${response.status}`, message);
      }

      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof CustomError) {
        throw error;
      }

      if (error instanceof TypeError && error.message.includes('fetch')) {
        const hint = `Check that UNLEASH_BASE_URL (${this.baseUrl}) is reachable.`;

        throw new CustomError(
          'NETWORK_ERROR',
          options.networkErrorMessage ?? 'Failed to connect to Unleash API',
          hint,
        );
      }

      throw error;
    }
  }

  /**
   * Requests without expecting a JSON response.
   *
   */
  private async request(
    path: string,
    init: RequestInit,
    options: {
      errorMessage: string;
      networkErrorMessage?: string;
    },
  ): Promise<void> {
    const url = `${this.baseUrl}${path.startsWith('/') ? '' : '/'}${path}`;
    const headers = {
      ...this.buildRequestHeaders(),
      ...(init.headers ? (init.headers as Record<string, string>) : {}),
    };

    try {
      const response = await fetch(url, {
        ...init,
        headers,
      });

      if (!response.ok) {
        const rawBody = await response.text();
        let message = `${options.errorMessage}: ${response.status} ${response.statusText}`;

        try {
          const parsed = JSON.parse(rawBody) as {
            message?: string;
            details?: Array<{ message?: string }>;
          };

          if (parsed.message) {
            message = parsed.message;
          } else if (parsed.details && Array.isArray(parsed.details)) {
            const detailMessages = parsed.details
              .map((detail) => detail.message)
              .filter((detail): detail is string => Boolean(detail));

            if (detailMessages.length > 0) {
              message = detailMessages.join(', ');
            }
          }
        } catch {
          if (rawBody && rawBody.length < 200) {
            message += `: ${rawBody}`;
          }
        }

        throw new CustomError(`HTTP_${response.status}`, message);
      }

      return;
    } catch (error) {
      if (error instanceof CustomError) {
        throw error;
      }

      if (error instanceof TypeError && error.message.includes('fetch')) {
        const hint = `Check that UNLEASH_BASE_URL (${this.baseUrl}) is reachable.`;

        throw new CustomError(
          'NETWORK_ERROR',
          options.networkErrorMessage ?? 'Failed to connect to Unleash API',
          hint,
        );
      }

      throw error;
    }
  }
}
