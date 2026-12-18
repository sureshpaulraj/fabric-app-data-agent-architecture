import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const questions = new Map([
  ['holds', 'Which invoices are on payment hold, and why?'],
  ['due', 'What invoices are overdue or due in the next 7 days?'],
  ['mismatch', 'Are any invoice lines mismatched with their purchase orders?'],
]);

const maxResponseBytes = 512 * 1024;
const maxAnswerCharacters = 16_000;
const itemIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function getAgentEndpoint(readIds: () => readonly [string, string]): URL | undefined {
  try {
    const [workspaceId, agentId] = readIds().map((id) => id.trim());
    if (workspaceId && agentId && itemIdPattern.test(workspaceId) && itemIdPattern.test(agentId)) {
      return new URL(`https://api.fabric.microsoft.com/v1/mcp/workspaces/${workspaceId}/dataagents/${agentId}/agent`);
    }
  } catch {
    // Missing or unreadable settings produce the same safe error as invalid IDs.
  }
  console.warn('Data Agent target is missing or invalid. Configure the workspace and item IDs.');
  return undefined;
}

export type InvoiceAnswer = {
  answer: string;
  error?: string;
  stage?: string;
  httpStatus?: number;
  reference?: string;
};

class FabricHttpError extends Error {
  constructor(readonly status: number, readonly reference?: string) {
    super('Fabric did not accept the Data Agent request.');
  }
}

function requestReference(headers: Headers) {
  const value = headers.get('x-ms-request-id') ?? headers.get('request-id') ??
    headers.get('x-ms-activity-id');
  return value && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value)
    ? value
    : undefined;
}

function limitBody(response: Response): Response {
  if (!response.body) return response;
  let bytes = 0;
  const stream = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      bytes += chunk.byteLength;
      if (bytes > maxResponseBytes) {
        controller.error(new Error('Data Agent response exceeded its limit.'));
      } else {
        controller.enqueue(chunk);
      }
    },
  }));
  return new Response(stream, { status: response.status, headers: response.headers });
}

export async function queryInvoiceAgent(
  questionId: string,
  getFabricToken: () => string,
  getEndpoint: () => URL | undefined,
): Promise<InvoiceAnswer> {
  const question = questions.get(questionId);
  if (!question) return { answer: '', error: 'QUESTION_NOT_ALLOWED' };
  return askAgent(question, getFabricToken, getEndpoint);
}

export async function queryCustomInvoiceQuestion(
  input: unknown,
  readOptIn: () => string,
  getFabricToken: () => string,
  getEndpoint: () => URL | undefined,
): Promise<InvoiceAnswer> {
  const question = typeof input === 'string' ? input.trim() : '';
  if (!question || question.length > 1000) {
    return { answer: '', error: 'INVALID_CUSTOM_QUESTION' };
  }
  try {
    if (readOptIn() !== 'enabled') return { answer: '', error: 'CUSTOM_QUESTIONS_DISABLED' };
  } catch {
    console.warn('Custom invoice questions have no readable deployment opt-in.');
    return { answer: '', error: 'CUSTOM_QUESTIONS_DISABLED' };
  }
  return askAgent(question, getFabricToken, getEndpoint);
}

async function askAgent(
  question: string,
  getFabricToken: () => string,
  getEndpoint: () => URL | undefined,
): Promise<InvoiceAnswer> {
  const endpoint = getEndpoint();
  if (!endpoint) return { answer: '', error: 'AGENT_NOT_CONFIGURED', stage: 'agent_configuration' };
  const client = new Client({ name: 'invoice-operations-demo', version: '1.0.0' });
  const signal = AbortSignal.timeout(210_000);
  let stage = 'owner_token';
  let httpFailure: FabricHttpError | undefined;

  try {
    const token = getFabricToken();
    if (!token) return { answer: '', error: 'OWNER_TOKEN_UNAVAILABLE', stage };

    const transport = new StreamableHTTPClientTransport(endpoint, {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
      fetch: async (input, init) => {
        const requestSignal = init?.signal ? AbortSignal.any([signal, init.signal]) : signal;
        const response = await fetch(input, { ...init, signal: requestSignal, redirect: 'error' });
        if (!response.ok && init?.method === 'POST') {
          httpFailure = new FabricHttpError(response.status, requestReference(response.headers));
          await response.body?.cancel();
          throw httpFailure;
        }
        return limitBody(response);
      },
    });

    stage = 'initialize';
    await client.connect(transport, { signal });
    stage = 'tools/list';
    const { tools, nextCursor } = await client.listTools(undefined, { signal });
    const tool = tools[0];
    if (tools.length !== 1 || nextCursor || !tool?.inputSchema.properties) {
      return { answer: '', error: 'UNEXPECTED_AGENT_TOOL', stage };
    }

    const strings = Object.entries(tool.inputSchema.properties)
      .filter(([, property]) => property !== null && typeof property === 'object' &&
        'type' in property && property.type === 'string');
    const questionField = strings.find(([name]) => name === 'question')?.[0] ??
      (strings.length === 1 ? strings[0]?.[0] : undefined);
    if (!questionField ||
        tool.inputSchema.required?.some((required) => required !== questionField)) {
      return { answer: '', error: 'UNEXPECTED_AGENT_TOOL', stage };
    }

    stage = 'tools/call';
    const result = await client.callTool({
      name: tool.name,
      arguments: { [questionField]: question },
    }, undefined, { signal, timeout: 210_000 });
    if (result.isError) return { answer: '', error: 'AGENT_REPORTED_ERROR', stage };
    const answer = 'content' in result && Array.isArray(result.content)
      ? result.content.flatMap((part) => part.type === 'text' ? [part.text] : [])
        .join('\n\n').trim()
      : '';
    return answer
      ? { answer: answer.slice(0, maxAnswerCharacters) }
      : { answer: '', error: 'EMPTY_AGENT_ANSWER', stage };
  } catch {
    if (httpFailure) {
      const { status, reference } = httpFailure;
      const error = status === 401 || status === 403 ? 'OWNER_ACCESS_DENIED'
        : status === 429 ? 'AGENT_THROTTLED' : 'AGENT_HTTP_ERROR';
      return { answer: '', error, stage, httpStatus: status, reference };
    }
    return {
      answer: '',
      error: stage === 'owner_token' ? 'OWNER_TOKEN_UNAVAILABLE'
        : signal.aborted ? 'AGENT_TIMEOUT' : 'AGENT_REQUEST_FAILED',
      stage,
    };
  } finally {
    try {
      await client.close();
    } catch {
      console.warn('Invoice Data Agent MCP transport did not close cleanly.');
    }
  }
}
