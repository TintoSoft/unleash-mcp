import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import {
  askForProjectId,
  handleToolError,
  resolveProjectId,
  type ServerContext,
} from '../context.js';
import { createFlagResourceLink } from '../utils/streaming.js';

const archiveFlagSchema = z.object({
  projectId: z
    .string()
    .optional()
    .describe(
      'Project ID where the feature flag resides (optional if UNLEASH_DEFAULT_PROJECT is set)',
    ),
  featureName: z.string().min(1).describe('Feature flag name'),
});

type ArchiveFlagInput = z.infer<typeof archiveFlagSchema>;

export async function archiveFlag(
  context: ServerContext,
  args: unknown,
  progressToken?: string | number,
): Promise<CallToolResult> {
  try {
    const input: ArchiveFlagInput = archiveFlagSchema.parse(args);

    const projectId = await resolveProjectId(input.projectId, context);
    if (!projectId) return askForProjectId(context);

    const mode = context.config.server.dryRun ? '[DRY RUN] ' : '';

    await context.notifyProgress(
      progressToken,
      0,
      100,
      `${mode}Reading "${input.featureName}" before archiving it...`,
    );

    const feature = await context.unleashClient.getFeature(projectId, input.featureName);
    const enabledEnvironmentsBeforeArchiving = (feature.environments ?? [])
      .filter((environment) => environment.enabled)
      .map((environment) => environment.name);

    await context.notifyProgress(
      progressToken,
      50,
      100,
      `${mode}Archiving "${input.featureName}"...`,
    );

    await context.unleashClient.archiveFeature(projectId, input.featureName);

    await context.notifyProgress(progressToken, 100, 100, `${mode}Flag archived`);

    const { url, resource } = createFlagResourceLink(
      context.config.unleash.baseUrl,
      projectId,
      input.featureName,
    );

    const apiUrl = `${context.config.unleash.baseUrl}/api/admin/projects/${encodeURIComponent(
      projectId,
    )}/features/${encodeURIComponent(input.featureName)}`;

    const message = `${mode}Archived "${input.featureName}". SDKs stop getting it and evaluate it as off.`;
    const enabledBefore = `Enabled before archiving: ${
      enabledEnvironmentsBeforeArchiving.length > 0
        ? enabledEnvironmentsBeforeArchiving.join(', ')
        : 'none'
    }.`;
    const note =
      'It can be revived from the Unleash UI, but it comes back disabled in every environment.';

    context.logger.info(message);

    return {
      content: [
        {
          type: 'text',
          text: `${message}\n${enabledBefore}\n${note}\nView feature: ${url}\nAdmin API: ${apiUrl}`,
        },
        {
          type: 'resource_link',
          name: input.featureName,
          uri: resource.uri,
          mimeType: resource.mimeType,
          title: resource.text,
        },
      ],
      structuredContent: {
        success: true,
        dryRun: context.config.server.dryRun,
        projectId,
        featureName: input.featureName,
        enabledEnvironmentsBeforeArchiving,
        links: {
          ui: url,
          api: apiUrl,
          resourceUri: resource.uri,
        },
      },
    };
  } catch (error) {
    return handleToolError(context, error, 'archive_flag');
  }
}

export const archiveFlagTool = {
  name: 'archive_flag',
  title: 'Archive flag',
  annotations: { readOnlyHint: false, destructiveHint: true },
  description: `Archive a feature flag: Unleash stops sending it to SDKs, which then evaluate it as off.

Use this once no deployed code reads the flag: the cleanup that removed it is released and every running instance has it. For flags that older clients may still evaluate (mobile apps, cached web builds), use complete_flag instead, which leaves the flag live.

Ask the user before archiving. The flag is read first and the response lists the environments where it was enabled, because a revived flag comes back disabled in every environment. This tool never deletes a flag permanently.`,
  inputSchema: archiveFlagSchema,
  implementation: archiveFlag,
};
