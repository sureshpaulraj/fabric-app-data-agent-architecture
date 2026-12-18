import { AudienceType, UserDataFunctions, type RayfinContext } from '@microsoft/fabric-user-data-functions';
import { getAgentEndpoint, queryCustomInvoiceQuestion, queryInvoiceAgent, type InvoiceAnswer } from './invoice-agent.js';

type InvoiceContext = RayfinContext<Record<string, never>, AudienceType.Fabric>;

function configuredEndpoint(ctx: InvoiceContext) {
  return getAgentEndpoint(() => [ctx.Secrets.INVOICE_AGENT_WORKSPACE_ID, ctx.Secrets.INVOICE_AGENT_ITEM_ID]);
}

const udf = new UserDataFunctions();

udf.func(
  'askInvoiceQuestion',
  async (
    ctx: RayfinContext<Record<string, never>, AudienceType.Fabric>,
    question: string,
  ): Promise<InvoiceAnswer> => {
    if (!ctx.user.id) return { answer: '', error: 'SIGN_IN_REQUIRED' };
    return queryCustomInvoiceQuestion(
      question,
      () => ctx.Secrets.INVOICE_DEMO_CUSTOM_QUESTIONS,
      () => ctx.Tokens.Fabric,
      () => configuredEndpoint(ctx),
    );
  },
  [],
);

udf.func(
  'askInvoiceAgent',
  async (
    ctx: RayfinContext<Record<string, never>, AudienceType.Fabric>,
    questionId: string,
  ): Promise<InvoiceAnswer> => {
    if (!ctx.user.id) return { answer: '', error: 'SIGN_IN_REQUIRED' };
    return queryInvoiceAgent(questionId, () => ctx.Tokens.Fabric, () => configuredEndpoint(ctx));
  },
  []
);
