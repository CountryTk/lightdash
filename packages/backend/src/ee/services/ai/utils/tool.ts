import { type ToolOutput } from '@lightdash/common';
import { tool as aiTool, type Tool, type ToolExecutionOptions } from 'ai';

type LegacyToolOutput = {
    result: string;
    metadata: { status: string } & Record<string, unknown>;
};

type LegacyToolExecuteResult =
    | LegacyToolOutput
    | PromiseLike<LegacyToolOutput>
    | AsyncIterable<LegacyToolOutput>;

type LegacyToolExecuteFunction<INPUT> = (
    input: INPUT,
    options: ToolExecutionOptions,
) => LegacyToolExecuteResult;

type LegacyToolConfig<INPUT> = Omit<
    Tool<INPUT, ToolOutput>,
    'execute' | 'type'
> & {
    type?: 'function';
    execute: LegacyToolExecuteFunction<INPUT>;
};

const legacyToolOutputToToolOutput = (output: LegacyToolOutput): ToolOutput => {
    if (output.metadata.status === 'error') {
        return { status: 'error', error: output.result };
    }

    return { status: 'success', type: 'string', result: output.result };
};

async function* mapLegacyToolOutput(
    output: AsyncIterable<LegacyToolOutput>,
): AsyncIterable<ToolOutput> {
    for await (const item of output) {
        yield legacyToolOutputToToolOutput(item);
    }
}

const isAsyncIterable = (
    value: LegacyToolExecuteResult,
): value is AsyncIterable<LegacyToolOutput> =>
    typeof value === 'object' &&
    value !== null &&
    Symbol.asyncIterator in value;

export const tool = <INPUT>(config: LegacyToolConfig<INPUT>) => {
    const adaptedConfig: Tool<INPUT, ToolOutput> = {
        ...config,
        type: 'function',
        execute: (input: INPUT, options: ToolExecutionOptions) => {
            const output = config.execute(input, options);
            if (isAsyncIterable(output)) {
                return mapLegacyToolOutput(output);
            }

            return Promise.resolve(output).then(legacyToolOutputToToolOutput);
        },
    };

    return aiTool(adaptedConfig);
};
