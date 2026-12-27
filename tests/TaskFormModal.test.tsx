import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TaskFormModal } from '../src/features/tasks/TaskFormModal';

vi.mock('../src/context/AppContext', () => ({
  useApp: () => ({
    user: { id: 'test-user' },
    preferences: { timezone: 'Asia/Ho_Chi_Minh' },
  }),
}));

describe('TaskFormModal mobile actions and recurring deadlines', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('keeps the create action in a sticky footer outside the scrolling fields', () => {
    render(<TaskFormModal onClose={vi.fn()} onSubmit={vi.fn().mockResolvedValue(undefined)} />);

    const createButton = screen.getByRole('button', { name: 'Tạo công việc' });
    expect(createButton).toBeVisible();
    expect(createButton.parentElement?.className).toContain('sticky');
    expect(createButton.closest('form')?.className).toContain('max-h-');
  });

  it('shows and saves a fixed report time for daily recurring tasks', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<TaskFormModal onClose={vi.fn()} onSubmit={onSubmit} />);

    const textFields = screen.getAllByRole('textbox');
    fireEvent.change(textFields[0], { target: { value: 'Đọc sách' } });
    fireEvent.change(screen.getAllByRole('combobox')[1], { target: { value: 'daily' } });

    const timeFields = document.querySelectorAll<HTMLInputElement>('input[type="time"]');
    const reportTime = timeFields[timeFields.length - 1];
    expect(reportTime).toBeTruthy();
    fireEvent.change(reportTime, { target: { value: '21:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tạo công việc' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].recurrence).toMatchObject({
      kind: 'daily',
      dailyDueTime: '21:30',
    });
  });
});
