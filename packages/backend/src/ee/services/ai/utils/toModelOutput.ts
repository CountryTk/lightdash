import { type ToolOutput } from '@lightdash/common';
import { type ToolResultPart } from 'ai';

const toolOutputToText = (output: ToolOutput): string => {
    const items = Array.isArray(output) ? output : [output];
    return items
        .map((item) =>
            item.status === 'error' ? item.error : String(item.result),
        )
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
