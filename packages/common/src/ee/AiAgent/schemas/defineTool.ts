import { type Schema } from 'ai';
import snakeCase from 'lodash/snakeCase';
import { type z } from 'zod';
import assertUnreachable from '../../../utils/assertUnreachable';
import { createAgentInputSchema } from './agentInputSchema';
import {
    createMcpCompatibleInputSchema,
    type McpCompatibleInputSchema,
} from './McpSchemaCompatLayer';
import {
    createMcpToolResultBuilders,
    resolveDescription,
} from './toolDefinitionUtils';

export type ToolRuntime = 'agent' | 'mcp';

export type ToolDescription = string | ((runtimeName: string) => string);

export type McpToolAnnotations = {
    readOnlyHint: boolean;
    destructiveHint: boolean;
    idempotentHint: boolean;
};

export type AgentModelOutput =
    | { type: 'text'; value: string }
    | { type: 'error-text'; value: string };

export type AgentToModelOutput<TOutput = unknown> = (args: {
    output: TOutput;
}) => AgentModelOutput;

export type ToolJsonValue =
    | string
    | number
    | boolean
    | null
    | ToolJsonValue[]
    | { [key: string]: ToolJsonValue };

export type ToolOutput =
    | { status: 'success'; type: 'json'; result: ToolJsonValue }
    | { status: 'success'; type: 'csv'; result: string }
    | { status: 'success'; type: 'string'; result: string }
    | { status: 'error'; error: string };

export type StandardAgentToolOutput = ToolOutput;

export type ToolMeta = Record<string, unknown>;

export type ToolInputSchema = z.ZodObject<z.ZodRawShape>;
export type ToolTransformedInputSchema<
    TInput extends ToolInputSchema = ToolInputSchema,
> = z.ZodType<unknown, z.ZodTypeDef, z.input<TInput>>;
export type ToolOutputSchema = z.ZodType<ToolOutput>;

export type AgentToolConfig<TOutputSchema extends ToolOutputSchema> = {
    toModelOutput: AgentToModelOutput<z.infer<TOutputSchema>>;
};

export type McpToolConfig = {
    name?: string;
    annotations: McpToolAnnotations;
};

export type McpTextContent = { type: 'text'; text: string };

export type McpTextResult = { content: [McpTextContent] };

export type McpErrorResult = {
    isError: true;
    content: [McpTextContent];
};

export type McpStructuredResult<TStructuredContent> = {
    content: [McpTextContent];
    structuredContent: TStructuredContent;
};

export type McpToolResultBuilders<TStructuredContent = unknown> = {
    text(text: string): McpTextResult;
    error(text: string): McpErrorResult;
    structured(
        text: string,
        structuredContent: TStructuredContent,
    ): McpStructuredResult<TStructuredContent>;
};

type AgentToolViewBase<TName extends string, TInput extends ToolInputSchema> = {
    name: TName;
    title: string;
    description: string;
    inputSchema: Schema<z.infer<TInput>>;
    meta: ToolMeta | undefined;
};

export type AgentToolView<
    TName extends string,
    TInput extends ToolInputSchema,
    TOutputSchema extends ToolOutputSchema,
> = AgentToolViewBase<TName, TInput> & {
    outputSchema: TOutputSchema;
    toModelOutput: AgentToModelOutput<z.infer<TOutputSchema>>;
};

type McpToolViewBase<
    TName extends string,
    TInput extends ToolInputSchema,
    TStructuredContent,
> = {
    name: string;
    canonicalName: TName;
    title: string;
    description: string;
    inputSchema: McpCompatibleInputSchema<TInput>;
    annotations: McpToolAnnotations;
    meta: ToolMeta | undefined;
    result: McpToolResultBuilders<TStructuredContent>;
};

export type McpToolView<
    TName extends string,
    TInput extends ToolInputSchema,
    TOutputSchema extends ToolOutputSchema,
> = McpToolViewBase<TName, TInput, z.infer<TOutputSchema>> & {
    outputSchema: TOutputSchema;
};

export type AgentOnlyAvailability<TOutputSchema extends ToolOutputSchema> = {
    runtime: 'agent';
    agent: AgentToolConfig<TOutputSchema>;
};

export type McpOnlyAvailability = {
    runtime: 'mcp';
    mcp: McpToolConfig;
};

export type AgentAndMcpAvailability<TOutputSchema extends ToolOutputSchema> = {
    runtime: 'both';
    agent: AgentToolConfig<TOutputSchema>;
    mcp: McpToolConfig;
};

export type ToolAvailability<TOutputSchema extends ToolOutputSchema> =
    | AgentOnlyAvailability<TOutputSchema>
    | McpOnlyAvailability
    | AgentAndMcpAvailability<TOutputSchema>;

type ToolDefinitionRuntimeViews<
    TName extends string,
    TInput extends ToolInputSchema,
    TOutputSchema extends ToolOutputSchema,
    TAvailability extends ToolAvailability<TOutputSchema>,
> =
    TAvailability extends AgentOnlyAvailability<TOutputSchema>
        ? { for(runtime: 'agent'): AgentToolView<TName, TInput, TOutputSchema> }
        : TAvailability extends McpOnlyAvailability
          ? { for(runtime: 'mcp'): McpToolView<TName, TInput, TOutputSchema> }
          : {
                for(
                    runtime: 'agent',
                ): AgentToolView<TName, TInput, TOutputSchema>;
                for(runtime: 'mcp'): McpToolView<TName, TInput, TOutputSchema>;
            };

export type ToolDefinition<
    TName extends string,
    TInput extends ToolInputSchema,
    TInputTransformed extends ToolTransformedInputSchema<TInput> = TInput,
    TOutputSchema extends ToolOutputSchema = ToolOutputSchema,
    TAvailability extends ToolAvailability<TOutputSchema> =
        ToolAvailability<TOutputSchema>,
> = {
    readonly name: TName;
    readonly title: string;
    readonly availability: TAvailability;
    readonly inputSchema: TInput;
    readonly inputSchemaTransformed: TInputTransformed;
    readonly outputSchema: TOutputSchema;
    readonly meta: ToolMeta | undefined;
    readonly description: string;
} & ToolDefinitionRuntimeViews<TName, TInput, TOutputSchema, TAvailability>;

export type ToolDefinitionInstance = ToolDefinition<
    string,
    ToolInputSchema,
    ToolTransformedInputSchema<ToolInputSchema>,
    ToolOutputSchema,
    ToolAvailability<ToolOutputSchema>
>;

export type ToolInput<T extends ToolDefinitionInstance> = z.infer<
    T['inputSchema']
>;

export type ToolInputTransformed<T extends ToolDefinitionInstance> = z.infer<
    T['inputSchemaTransformed']
>;

export type ToolDefinitionArgs<
    TName extends string,
    TInput extends ToolInputSchema,
    TInputTransformed extends ToolTransformedInputSchema<TInput>,
    TOutputSchema extends ToolOutputSchema,
    TAvailability extends ToolAvailability<TOutputSchema>,
> = {
    name: TName;
    title: string;
    description: ToolDescription;
    availability: TAvailability;
    inputSchema: TInput;
    inputSchemaTransformed?: TInputTransformed;
    outputSchema: TOutputSchema;
    meta?: ToolMeta;
};

export function defineTool<
    TName extends string,
    TInput extends ToolInputSchema,
    TOutputSchema extends ToolOutputSchema,
    TAvailability extends ToolAvailability<TOutputSchema>,
>(
    def: ToolDefinitionArgs<
        TName,
        TInput,
        TInput,
        TOutputSchema,
        TAvailability
    > & {
        inputSchemaTransformed?: undefined;
    },
): ToolDefinition<TName, TInput, TInput, TOutputSchema, TAvailability>;
export function defineTool<
    TName extends string,
    TInput extends ToolInputSchema,
    TInputTransformed extends ToolTransformedInputSchema<TInput>,
    TOutputSchema extends ToolOutputSchema,
    TAvailability extends ToolAvailability<TOutputSchema>,
>(
    def: ToolDefinitionArgs<
        TName,
        TInput,
        TInputTransformed,
        TOutputSchema,
        TAvailability
    > & {
        inputSchemaTransformed: TInputTransformed;
    },
): ToolDefinition<
    TName,
    TInput,
    TInputTransformed,
    TOutputSchema,
    TAvailability
>;
export function defineTool<
    TName extends string,
    TInput extends ToolInputSchema,
    TOutputSchema extends ToolOutputSchema,
>(
    def: ToolDefinitionArgs<
        TName,
        TInput,
        ToolTransformedInputSchema<TInput>,
        TOutputSchema,
        ToolAvailability<TOutputSchema>
    >,
): ToolDefinition<
    TName,
    TInput,
    ToolTransformedInputSchema<TInput>,
    TOutputSchema
> {
    const inputSchemaTransformed =
        def.inputSchemaTransformed ?? def.inputSchema;

    const buildAgentView = (
        agentConfig: AgentToolConfig<TOutputSchema>,
    ): AgentToolView<TName, TInput, TOutputSchema> => ({
        name: def.name,
        title: def.title,
        description: resolveDescription(def.description, def.name),
        inputSchema: createAgentInputSchema(def.inputSchema),
        outputSchema: def.outputSchema,
        meta: def.meta,
        toModelOutput: agentConfig.toModelOutput,
    });

    const buildMcpView = (
        mcpConfig: McpToolConfig,
    ): McpToolView<TName, TInput, TOutputSchema> => {
        const mcpName = mcpConfig.name ?? snakeCase(def.name);
        return {
            name: mcpName,
            canonicalName: def.name,
            title: def.title,
            description: resolveDescription(def.description, mcpName),
            inputSchema: createMcpCompatibleInputSchema(def.inputSchema),
            annotations: mcpConfig.annotations,
            outputSchema: def.outputSchema,
            meta: def.meta,
            result: createMcpToolResultBuilders<z.infer<TOutputSchema>>(),
        };
    };

    const base = {
        name: def.name,
        title: def.title,
        availability: def.availability,
        inputSchema: def.inputSchema,
        inputSchemaTransformed,
        outputSchema: def.outputSchema,
        meta: def.meta,
        get description() {
            return resolveDescription(def.description, def.name);
        },
    };

    switch (def.availability.runtime) {
        case 'agent': {
            const { agent } = def.availability;
            return {
                ...base,
                for(runtime: 'agent') {
                    switch (runtime) {
                        case 'agent':
                            return buildAgentView(agent);
                        default:
                            return assertUnreachable(
                                runtime,
                                'Unknown tool runtime',
                            );
                    }
                },
            };
        }
        case 'mcp': {
            const { mcp } = def.availability;
            return {
                ...base,
                for(runtime: 'mcp') {
                    switch (runtime) {
                        case 'mcp':
                            return buildMcpView(mcp);
                        default:
                            return assertUnreachable(
                                runtime,
                                'Unknown tool runtime',
                            );
                    }
                },
            };
        }
        case 'both': {
            const { agent, mcp } = def.availability;
            return {
                ...base,
                for(runtime: ToolRuntime) {
                    switch (runtime) {
                        case 'agent':
                            return buildAgentView(agent);
                        case 'mcp':
                            return buildMcpView(mcp);
                        default:
                            return assertUnreachable(
                                runtime,
                                'Unknown tool runtime',
                            );
                    }
                },
            };
        }
        default:
            return assertUnreachable(
                def.availability,
                'Unknown tool availability',
            );
    }
}
