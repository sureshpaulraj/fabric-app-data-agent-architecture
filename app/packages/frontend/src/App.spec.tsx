import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { getRayfinClient, invoke, invokeCustom } = vi.hoisted(() => ({
  getRayfinClient: vi.fn(),
  invoke: vi.fn(),
  invokeCustom: vi.fn(),
}));

vi.mock('./lib/rayfin-client', () => ({ getRayfinClient }));

import App from '@/App';

describe('Invoice Operations chat', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    getRayfinClient.mockResolvedValue({
      functions: { askInvoiceAgent: { invoke }, askInvoiceQuestion: { invoke: invokeCustom } },
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('sends only an approved question ID and displays the result and owner identity', async () => {
    invoke.mockResolvedValue({ answer: 'DEMO-1001 is on hold for an off-PO item.' });
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Which invoices are on payment hold/ }));

    expect(await screen.findByText(/DEMO-1001 is on hold/)).toBeInTheDocument();
    expect(invoke).toHaveBeenCalledExactlyOnceWith({ questionId: 'holds' }, { timeoutMs: 235_000 });
    expect(screen.getByText(/Answered in \d+\.\d+s/)).toBeInTheDocument();
    expect(screen.getByText(/Queries use the app owner's Fabric permissions/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /overdue or due/ })).toBeEnabled();
    expect(screen.getByRole('textbox', { name: 'Your invoice question' })).toBeEnabled();
  });

  it('does not present a Fabric permissions failure or its latency as an answer', async () => {
    const requestId = '12345678-1234-1234-1234-123456789abc';
    invoke.mockResolvedValue({
      answer: '', error: 'OWNER_ACCESS_DENIED', stage: 'initialize', httpStatus: 403,
      reference: requestId,
    });
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Which invoices are on payment hold/ }));

    expect(await screen.findByText(/Fabric did not authorize the app owner/)).toBeInTheDocument();
    expect(screen.getByText(`Correlation ID: ${requestId}`)).toBeInTheDocument();
    expect(screen.getByText(/stage=initialize; code=OWNER_ACCESS_DENIED; httpStatus=403/)).toBeInTheDocument();
    expect(screen.getByText(/Failed in \d+\.\d+s/)).toBeInTheDocument();
    expect(screen.queryByText(/Answered in/)).not.toBeInTheDocument();
  });

  it('clears loading and redacts Function transport failures', async () => {
    invoke.mockRejectedValue(new Error('raw platform detail'));
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Which invoices are on payment hold/ }));
    expect(screen.getByRole('status')).toHaveTextContent(/Asking the Data Agent/);
    expect(screen.getByRole('button', { name: /overdue or due/ })).toBeDisabled();
    expect(await screen.findByText(/The Fabric Function could not be invoked/)).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByText('raw platform detail')).not.toBeInTheDocument();
  });

  it('runs an overview check in the same chat and updates only that check', async () => {
    invoke.mockResolvedValue({ answer: 'No invoices are overdue or due within seven days.' });
    render(<App />);

    const dueDates = within(screen.getByRole('article', { name: 'Due dates' }));
    const paymentHolds = within(screen.getByRole('article', { name: 'Payment holds' }));
    expect(dueDates.getByText('Not run')).toBeInTheDocument();
    const progress = screen.getByRole('progressbar', { name: 'Checks with answers' });
    expect(progress).toHaveAttribute('aria-valuenow', '0');

    fireEvent.click(dueDates.getByRole('button', { name: 'Run check: Due dates' }));

    expect(screen.getByRole('heading', { name: 'Agent chat' })).toHaveFocus();
    expect(dueDates.getByText('Running')).toBeInTheDocument();
    expect(paymentHolds.getByRole('button')).toBeDisabled();
    expect(await screen.findByText('No invoices are overdue or due within seven days.')).toBeInTheDocument();
    expect(dueDates.getByText(/Answered · \d+\.\d+s/)).toBeInTheDocument();
    const chart = within(screen.getByRole('region', { name: 'Check response times' }));
    expect(chart.getByText('Due dates')).toBeInTheDocument();
    expect(chart.getByText(/^\d+\.\d+s$/)).toBeInTheDocument();
    expect(chart.queryByText('Payment holds')).not.toBeInTheDocument();
    expect(paymentHolds.getByText('Not run')).toBeInTheDocument();
    expect(progress).toHaveAttribute('aria-valuenow', '1');
    expect(invoke).toHaveBeenCalledExactlyOnceWith({ questionId: 'due' }, { timeoutMs: 235_000 });

    invoke.mockRejectedValueOnce(new Error('raw platform detail'));
    fireEvent.click(dueDates.getByRole('button', { name: 'Run again: Due dates' }));

    expect(await dueDates.findByText(/Failed · \d+\.\d+s/)).toBeInTheDocument();
    expect(progress).toHaveAttribute('aria-valuenow', '0');
    expect(chart.getByText(/Run a reviewed check/)).toBeInTheDocument();
  });

  it('sends trimmed typed text without counting it as a reviewed check', async () => {
    invokeCustom.mockResolvedValue({ answer: 'The total is $820.25.' });
    render(<App />);

    const input = screen.getByRole('textbox', { name: 'Your invoice question' });
    const send = screen.getByRole('button', { name: 'Send' });
    fireEvent.change(input, { target: { value: '  ' } });
    expect(send).toBeDisabled();
    fireEvent.change(input, { target: { value: '  What is the total on DEMO-1001?  ' } });
    fireEvent.click(send);
    expect(screen.getByRole('status')).toHaveTextContent(/Asking the Data Agent/);
    expect(await screen.findByText('The total is $820.25.')).toBeInTheDocument();
    expect(invokeCustom).toHaveBeenCalledExactlyOnceWith(
      { question: 'What is the total on DEMO-1001?' }, { timeoutMs: 235_000 },
    );
    expect(invoke).not.toHaveBeenCalled();
    expect(input).toHaveValue('');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
    expect(screen.getByText(/Run a reviewed check to see its response time/)).toBeInTheDocument();
  });
});
