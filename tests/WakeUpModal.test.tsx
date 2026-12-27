import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { WakeUpModal } from '../src/features/wakeup/WakeUpModal';
import type { useWakeUp } from '../src/features/wakeup/useWakeUp';

function wakeUpMock(confirm: ReturnType<typeof vi.fn>) {
  return {
    confirm,
    challenge: { type: 'pattern', prompt: '1, 2, 3, ?', choices: ['4', '5', '6'], answer: '4' },
    lastWrongAnswer: false,
  } as unknown as ReturnType<typeof useWakeUp>;
}

describe('WakeUpModal', () => {
  it('shows save errors and allows retry instead of leaking a rejected promise', async () => {
    const confirm = vi.fn()
      .mockRejectedValueOnce(new Error('Mất kết nối mạng.'))
      .mockResolvedValueOnce({ ok: true });
    const onClose = vi.fn();
    render(<WakeUpModal wakeUp={wakeUpMock(confirm)} onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: '4' }));
    expect(await screen.findByText('Mất kết nối mạng.')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: '4' }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  it('blocks duplicate confirmation while the first request is pending', async () => {
    let resolve!: (value: { ok: boolean }) => void;
    const confirm = vi.fn(() => new Promise<{ ok: boolean }>((done) => { resolve = done; }));
    render(<WakeUpModal wakeUp={wakeUpMock(confirm)} onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: '4' }));
    const choice = screen.getByRole('button', { name: '4' });
    expect(choice).toBeDisabled();
    fireEvent.click(choice);
    expect(confirm).toHaveBeenCalledTimes(1);

    await act(async () => { resolve({ ok: true }); });
  });
});
