import {
  ArrowDown,
  ArrowRight,
  Bot,
  CalendarClock,
  Check,
  CircleAlert,
  FileCheck2,
  FileSearch,
  Layers3,
  LoaderCircle,
  Moon,
  ReceiptText,
  Send,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import { getRayfinClient } from './lib/rayfin-client';
import { useAppTheme } from './hooks/use-theme';
import './App.css';

const sampleQuestions = [
  {
    id: 'holds', title: 'Payment holds', icon: ReceiptText,
    description: 'Find blocked payments and what needs to be resolved.',
    text: 'Which invoices are on payment hold, and why?',
  },
  {
    id: 'due', title: 'Due dates', icon: CalendarClock,
    description: 'Review overdue invoices and payments due in the next seven days.',
    text: 'What invoices are overdue or due in the next 7 days?',
  },
  {
    id: 'mismatch', title: 'PO mismatches', icon: FileSearch,
    description: 'Identify invoice lines that don’t match their purchase orders.',
    text: 'Are any invoice lines mismatched with their purchase orders?',
  },
] as const;

type Question = (typeof sampleQuestions)[number];

type Message = {
  id: string;
  questionId?: Question['id'];
  role: 'user' | 'assistant' | 'error';
  content: string;
  latencyMs?: number;
  reference?: string;
  diagnostic?: string;
};

const errors: Record<string, string> = {
  AGENT_NOT_CONFIGURED: 'The Data Agent target is not configured. Ask the app owner to set its workspace and item IDs.',
  SIGN_IN_REQUIRED: 'Sign in to the Fabric app to run the demo.',
  QUESTION_NOT_ALLOWED: 'Select one of the reviewed demo questions.',
  CUSTOM_QUESTIONS_DISABLED: 'Typed questions are not enabled for this deployment. You can still run the three reviewed checks.',
  INVALID_CUSTOM_QUESTION: 'Enter an invoice question between 1 and 1,000 characters.',
  OWNER_TOKEN_UNAVAILABLE: 'The Fabric Function did not receive a token for the app owner.',
  OWNER_ACCESS_DENIED: 'Fabric did not authorize the app owner to query this Data Agent. Check the owner’s access to the agent and its sources.',
  AGENT_THROTTLED: 'The Data Agent is busy. Wait briefly, then try again.',
  AGENT_TIMEOUT: 'The Data Agent timed out. Try again.',
  EMPTY_AGENT_ANSWER: 'The Data Agent returned no answer.',
};

function createMessageId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
}

function monotonicNow() {
  return performance.now();
}

function formatLatency(latencyMs: number) {
  return `${(latencyMs / 1000).toFixed(1)}s`;
}

function App() {
  const { isDark, toggleTheme } = useAppTheme();
  const [messages, setMessages] = useState<Message[]>([]);
  const [activeQuestion, setActiveQuestion] = useState<Question['id'] | 'custom'>();
  const [draft, setDraft] = useState('');
  const messageList = useRef<HTMLDivElement>(null);
  const chatHeading = useRef<HTMLHeadingElement>(null);
  const latestResults = new Map<Question['id'], Message>();
  for (const message of messages) {
    if (message.role !== 'user' && message.questionId) latestResults.set(message.questionId, message);
  }
  const responseTimes = sampleQuestions.flatMap(({ id, title }) => {
    const result = latestResults.get(id);
    return result?.role === 'assistant' && result.latencyMs !== undefined
      ? [{ id, title, latencyMs: result.latencyMs }]
      : [];
  });
  const axisMaxMs = Math.max(1000, ...responseTimes.map(({ latencyMs }) => Math.ceil(latencyMs / 1000) * 1000));
  const completedChecks = responseTimes.length;

  useEffect(() => {
    const list = messageList.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, activeQuestion]);

  async function submitQuestion({ id, text }: { id?: Question['id']; text: string }, fromOverview = false) {
    if (activeQuestion) return;
    if (fromOverview) chatHeading.current?.focus();
    setMessages((current) => [
      ...current,
      { id: createMessageId(), questionId: id, role: 'user', content: text },
    ]);
    setActiveQuestion(id ?? 'custom');
    const startedAt = monotonicNow();

    try {
      const client = await getRayfinClient();
      const options = { timeoutMs: 235_000 };
      const { answer, error, stage, reference, httpStatus } = id
        ? await client.functions.askInvoiceAgent.invoke({ questionId: id }, options)
        : await client.functions.askInvoiceQuestion.invoke({ question: text }, options);
      const latencyMs = monotonicNow() - startedAt;
      setMessages((current) => [
        ...current,
        error || !answer
          ? {
            id: createMessageId(),
            questionId: id,
            role: 'error',
            content: errors[error ?? 'EMPTY_AGENT_ANSWER'] ?? 'The Fabric Function did not receive an answer from the Data Agent.',
            latencyMs,
            reference,
            diagnostic: [stage && `stage=${stage}`, error && `code=${error}`,
              httpStatus && `httpStatus=${httpStatus}`].filter(Boolean).join('; '),
          }
          : { id: createMessageId(), questionId: id, role: 'assistant', content: answer, latencyMs },
      ]);
    } catch {
      const latencyMs = monotonicNow() - startedAt;
      setMessages((current) => [
        ...current,
        {
          id: createMessageId(),
          questionId: id,
          role: 'error',
          content: 'The Fabric Function could not be invoked. Check app access and the deployed Function.',
          latencyMs,
          diagnostic: 'stage=function_invocation',
        },
      ]);
    } finally {
      setActiveQuestion(undefined);
    }
  }

  function submitDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (activeQuestion || !text || text.length > 1000) return;
    setDraft('');
    void submitQuestion({ text });
  }

  return (
    <main className="invoice-app">
      <header className="app-header">
        <a className="brand" href="#top" aria-label="Invoice Operations home">
          <span className="brand-mark"><Layers3 aria-hidden="true" /></span>
          <span className="brand-copy">
            <span className="brand-eyebrow">MICROSOFT FABRIC · RAYFIN</span>
            <span className="brand-title">Invoice Operations</span>
          </span>
        </a>
        <div className="header-actions">
          <span className="identity-pill"><ShieldCheck aria-hidden="true" /> Signed in as you</span>
          <button
            className="icon-button"
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${isDark ? 'light' : 'dark'} theme`}
            title={`Switch to ${isDark ? 'light' : 'dark'} theme`}
          >
            {isDark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          </button>
        </div>
      </header>

      <div className="workspace-layout" id="top">
        <section className="overview-hero" aria-labelledby="overview-title">
          <div>
            <p className="section-kicker"><Sparkles aria-hidden="true" /> ACCOUNTS PAYABLE</p>
            <h1 id="overview-title">Invoice review desk</h1>
            <p className="hero-description">
              Review payment holds, upcoming due dates, and purchase order exceptions in the synthetic invoice dataset.
            </p>
            <a className="hero-link" href="#conversation">Go to agent chat <ArrowDown aria-hidden="true" /></a>
          </div>
          <div className="review-progress">
            <p className="section-kicker"><FileCheck2 aria-hidden="true" /> THIS SESSION</p>
            <p className="progress-count">
              <strong>{completedChecks}</strong> / {sampleQuestions.length}
            </p>
            <p className="progress-label" id="progress-label">Checks with answers</p>
            <div
              className="progress-track"
              role="progressbar"
              aria-labelledby="progress-label"
              aria-valuenow={completedChecks}
              aria-valuemin={0}
              aria-valuemax={sampleQuestions.length}
            >
              {sampleQuestions.map(({ id }) => (
                <span key={id} data-completed={latestResults.get(id)?.role === 'assistant'} />
              ))}
            </div>
          </div>
        </section>

        <section className="checks-section" aria-labelledby="checks-title">
          <div className="section-heading">
            <div>
              <p className="section-kicker">REVIEW WORKFLOWS</p>
              <h2 id="checks-title">Invoice checks</h2>
            </div>
            <p>Run a check to see its answer in the chat.</p>
          </div>
          <div className="checks-grid">
            {sampleQuestions.map((question, index) => {
              const { id, title, description, icon: Icon } = question;
              const result = latestResults.get(id);
              const running = activeQuestion === id;
              const status = running ? 'Running' : result?.role === 'assistant' ? 'Answered'
                : result?.role === 'error' ? 'Failed' : 'Not run';
              return (
                <article className="check-card" key={id} aria-labelledby={`check-${id}`}>
                  <div className="check-top">
                    <span className="check-icon"><Icon aria-hidden="true" /></span>
                    <span className="check-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                  </div>
                  <h3 id={`check-${id}`}>{title}</h3>
                  <p>{description}</p>
                  <div className="check-footer">
                    <span className="check-status" data-status={status}>
                      {status}{!running && result?.latencyMs !== undefined ? ` · ${formatLatency(result.latencyMs)}` : ''}
                    </span>
                    <button
                      type="button"
                      className="check-action"
                      aria-label={`${result ? 'Run again' : 'Run check'}: ${title}`}
                      disabled={activeQuestion !== undefined}
                      onClick={() => void submitQuestion(question, true)}
                    >
                      {result ? 'Run again' : 'Run check'} <ArrowRight aria-hidden="true" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section className="timing-panel" aria-labelledby="timing-title">
          <div className="section-heading">
            <div>
              <p className="section-kicker">THIS SESSION</p>
              <h2 id="timing-title">Check response times</h2>
            </div>
            <p>Latest run, shown only for reviewed checks that answered successfully.</p>
          </div>
          {responseTimes.length ? (
            <ul className="timing-bars">
              {responseTimes.map(({ id, title, latencyMs }) => (
                <li key={id} className="timing-row">
                  <span>{title}</span>
                  <div className="timing-track" aria-hidden="true">
                    <span style={{ width: `${100 * latencyMs / axisMaxMs}%` }} />
                  </div>
                  <span className="timing-value">{formatLatency(latencyMs)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="timing-empty">Run a reviewed check to see its response time here.</p>}
        </section>

        <section className="chat-panel" id="conversation" aria-labelledby="chat-title">
          <div className="chat-header">
            <span className="check-icon"><Bot aria-hidden="true" /></span>
            <div>
              <h2 id="chat-title" tabIndex={-1} ref={chatHeading}>Agent chat</h2>
              <p>Invoice Operations Data Agent</p>
            </div>
          </div>
          <div className="message-list" aria-live="polite" ref={messageList}>
            {messages.length === 0 && (
              <div className="empty-conversation">
                <span className="empty-icon"><Bot aria-hidden="true" /></span>
                <h3>Start with a question</h3>
                <p>Type an invoice question or choose one of the suggested questions below.</p>
              </div>
            )}

            {messages.map((message) => (
              <article
                className={`message-row message-${message.role}`}
                key={message.id}
                aria-label={message.role === 'user' ? 'Your question' : message.role === 'error' ? 'Error' : 'Data Agent answer'}
              >
                {message.role !== 'user' && (
                  <span className={`message-avatar ${message.role === 'error' ? 'avatar-error' : ''}`}>
                    {message.role === 'error' ? <CircleAlert aria-hidden="true" /> : <Bot aria-hidden="true" />}
                  </span>
                )}
                <div className="message-content">
                  <div className="message-bubble">
                    {message.role === 'assistant' ? (
                      <div className="markdown-answer"><ReactMarkdown disallowedElements={['img']}>{message.content}</ReactMarkdown></div>
                    ) : (
                      <p>{message.content}</p>
                    )}
                    {message.diagnostic && <p className="request-reference">Diagnostics: {message.diagnostic}</p>}
                    {message.reference && <p className="request-reference">Correlation ID: {message.reference}</p>}
                  </div>
                  {message.latencyMs !== undefined && (
                    <div className="message-meta">
                      <span>
                        {message.role === 'error'
                          ? <CircleAlert aria-hidden="true" />
                          : <Check aria-hidden="true" />}
                        {message.role === 'error' ? 'Failed in' : 'Answered in'}{' '}
                        {formatLatency(message.latencyMs)}
                      </span>
                    </div>
                  )}
                </div>
              </article>
            ))}

            {activeQuestion && (
              <div className="message-row message-assistant" role="status" aria-live="polite">
                <span className="message-avatar"><Bot aria-hidden="true" /></span>
                <div className="message-content">
                  <div className="message-bubble pending-bubble">
                    <LoaderCircle className="loading-icon" aria-hidden="true" />
                    <span>Asking the Data Agent through Fabric Functions…</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="question-chips demo-prompts" role="group" aria-label="Demo questions">
            {sampleQuestions.map((sample) => (
              <button
                className="question-chip"
                key={sample.id}
                type="button"
                onClick={() => void submitQuestion(sample)}
                disabled={activeQuestion !== undefined}
              >
                {sample.text}
              </button>
            ))}
          </div>
          <form className="question-form" onSubmit={submitDraft}>
            <label htmlFor="invoice-question">Your invoice question</label>
            <div className="question-entry">
              <input
                id="invoice-question"
                name="question"
                type="text"
                placeholder="e.g. Which invoices are on payment hold?"
                maxLength={1000}
                autoComplete="off"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
              <button type="submit" disabled={activeQuestion !== undefined || !draft.trim()}>
                <Send aria-hidden="true" /> Send
              </button>
            </div>
          </form>
          <div className="panel-footer">
            <span>Answers may take a few moments.</span>
            <span><ShieldCheck aria-hidden="true" /> Queries use the app owner's Fabric permissions, not the viewer's.</span>
          </div>
        </section>
        <footer className="page-footer">
          <span>Invoice Operations demo</span>
          <span>Rayfin Function · Fabric Data Agent MCP</span>
        </footer>
      </div>
    </main>
  );
}

export default App;
