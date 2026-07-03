import assertUnreachable from '../../../utils/assertUnreachable';
import {
    type AgentToModelOutput,
    type McpErrorResult,
    type McpStructuredResult,
    type McpTextResult,
    type McpToolResultBuilders,
    type StandardAgentToolOutput,
    type ToolDescription,
    type ToolOutput,
    type ToolRuntime,
} from './defineTool';

export const resolveDescription = (
    description: ToolDescription,
    runtimeName: string,
): string =>
    typeof description === 'function' ? description(runtimeName) : description;

export const assertAvailable = (
    name: string,
    availability: readonly ToolRuntime[],
    runtime: ToolRuntime,
): void => {
    if (!availability.includes(runtime)) {
        throw new Error(
            `Tool "${name}" is not available in the ${runtime} runtime`,
        );
    }
};

const getToolOutputText = (output: ToolOutput): string => {
    const items = Array.isArray(output) ? output : [output];
    return items
        .map((item) => {
            if (item.status === 'error') return item.error;
            switch (item.type) {
                case 'json':
                    return JSON.stringify(item.result, null, 2);
                case 'csv':
                case 'string':
                    return item.result;
                default:
                    return assertUnreachable(item, 'Unknown tool output type');
            }
        })
        .join('\n');
};

const hasToolOutputError = (output: ToolOutput): boolean =>
    Array.isArray(output)
        ? output.some((item) => item.status === 'error')
        : output.status === 'error';

export const defaultAgentToModelOutput: AgentToModelOutput<
    StandardAgentToolOutput
> = ({ output }) => ({
    type: hasToolOutputError(output) ? 'error-text' : 'text',
    value: getToolOutputText(output),
});

const text = (textContent: string): McpTextResult => ({
    content: [{ type: 'text', text: textContent }],
});

const error = (textContent: string): McpErrorResult => ({
    isError: true,
    content: [{ type: 'text', text: textContent }],
});

const structured = <TStructuredContent>(
    textContent: string,
    structuredContent: TStructuredContent,
): McpStructuredResult<TStructuredContent> => ({
    content: [{ type: 'text', text: textContent }],
    structuredContent,
});

export const createMcpToolResultBuilders = <
    TStructuredContent = unknown,
>(): McpToolResultBuilders<TStructuredContent> => ({
    text,
    error,
    structured,
});
