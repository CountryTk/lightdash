import { z } from 'zod';
import {
    isSameDashboardRoute,
    isSameLocation,
} from '../../../../utils/dashboardRoutes';
import { type AiAgentToolResult } from '../types';

type LocationLike = Parameters<typeof isSameLocation>[1];

const successfulContentToolOutputSchema = z.object({
    status: z.literal('success'),
    type: z.literal('json'),
    result: z.object({
        metadata: z.object({
            status: z.literal('success'),
            href: z.string(),
            uuid: z.string(),
            slug: z.string(),
        }),
    }),
});

const getDashboardNavigationTargetFromContentToolResult = (
    toolResult: AiAgentToolResult,
):
    | {
          dashboardUrl: string;
          dashboardUuid: string;
          dashboardSlug: string;
      }
    | undefined => {
    if (toolResult.isPreliminary) return undefined;

    if (
        toolResult.toolName !== 'createContent' &&
        toolResult.toolName !== 'editContent'
    ) {
        return undefined;
    }
    if (toolResult.toolArgs.type !== 'dashboard') return undefined;

    const output = successfulContentToolOutputSchema.safeParse(
        toolResult.toolResult,
    );
    if (!output.success) return undefined;

    const { metadata } = output.data.result;
    return {
        dashboardUrl: metadata.href,
        dashboardUuid: metadata.uuid,
        dashboardSlug: metadata.slug,
    };
};

export const getDashboardNavigationUrlFromContentToolResult = (
    projectUuid: string,
    toolResult: AiAgentToolResult,
    location: LocationLike = window.location,
): string | null => {
    const target =
        getDashboardNavigationTargetFromContentToolResult(toolResult);
    if (
        !target ||
        isSameLocation(target.dashboardUrl, location) ||
        isSameDashboardRoute({
            location,
            projectUuid,
            dashboardUuid: target.dashboardUuid,
            dashboardSlug: target.dashboardSlug,
        })
    )
        return null;

    return target.dashboardUrl;
};
