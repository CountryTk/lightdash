import { type ToolOutput } from '@lightdash/common';
import { getEditDbtProject } from './editDbtProject';

type EditDbtProjectTool = ReturnType<typeof getEditDbtProject>;

type EditDbtProjectOutput = Exclude<ToolOutput, ToolOutput[]>;

const isAsyncIterable = (value: unknown): value is AsyncIterable<unknown> =>
    value != null && typeof value === 'object' && Symbol.asyncIterator in value;

// Minimal successful writeback result covering the fields the tool destructures.
const successResult = {
    prUrl: 'https://github.com/acme/dbt/pull/7',
    prAction: 'opened' as const,
    commitSha: 'abc123',
    additions: 4,
    deletions: 4,
    output: 'Updated four descriptions.',
    projectName: 'Analytics',
    repository: 'acme/dbt',
    previewDeployConfigured: true,
    previewUrl: null,
    steps: [],
};

const executeEditDbtProject = (
    tool: EditDbtProjectTool,
    args: Partial<{
        prompt: string | null;
        prUrl: string | null;
        fromActiveChangeset: boolean;
        startNewPullRequest: boolean | null;
    }> = {},
) =>
    (async (): Promise<EditDbtProjectOutput> => {
        const output = await tool.execute!(
            {
                prompt: 'fix the descriptions',
                prUrl: null,
                fromActiveChangeset: false,
                startNewPullRequest: false,
                ...args,
            },
            {
                messages: [],
                toolCallId: 'tool-call-1',
            },
        );

        if (isAsyncIterable(output) || Array.isArray(output)) {
            throw new Error('Expected non-streaming single tool output item');
        }

        return output;
    })();

describe('getEditDbtProject', () => {
    it('forwards startNewPullRequest: true to the editDbtProject dependency', async () => {
        const editDbtProject = vi.fn().mockResolvedValue(successResult);

        await executeEditDbtProject(getEditDbtProject({ editDbtProject }), {
            startNewPullRequest: true,
        });

        expect(editDbtProject).toHaveBeenCalledWith(
            expect.objectContaining({ startNewPullRequest: true }),
        );
    });

    it('forwards a null startNewPullRequest unchanged (default follow-up)', async () => {
        const editDbtProject = vi.fn().mockResolvedValue(successResult);

        await executeEditDbtProject(getEditDbtProject({ editDbtProject }), {
            startNewPullRequest: null,
        });

        expect(editDbtProject).toHaveBeenCalledWith(
            expect.objectContaining({ startNewPullRequest: null }),
        );
    });

    it('reports an opened PR without leaking the URL into the reply', async () => {
        const editDbtProject = vi.fn().mockResolvedValue(successResult);

        const output = await executeEditDbtProject(
            getEditDbtProject({ editDbtProject }),
        );

        expect(output.status).toBe('success');
        if (output.status === 'error') {
            throw new Error(`Unexpected error output: ${output.error}`);
        }

        expect(output.metadata?.status).toBe('success');
        expect(output.metadata?.prUrl).toBe(successResult.prUrl);
        expect(output.result).not.toContain(successResult.prUrl);
    });
});
