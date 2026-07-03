import { assertUnreachable, type ToolOutput } from '@lightdash/common';
import { type ToolResultPart } from 'ai';

const toolOutputToText = (output: ToolOutput): string => {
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

export const toModelOutput = (
    output: ToolOutput,
): ToolResultPart['output'] => ({
    type: hasToolOutputError(output) ? 'error-text' : 'text',
    value: toolOutputToText(output),
});
