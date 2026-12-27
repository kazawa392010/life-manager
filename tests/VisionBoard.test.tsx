import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { VisionBoard } from '../src/features/motivation/VisionBoard';
import type { MotivationImage } from '../src/types';

const image: MotivationImage = {
  id: 'image-1',
  userId: 'user-1',
  storagePath: 'motivation/image-1',
  caption: 'Mục tiêu',
  positionX: 20,
  positionY: 30,
  width: 220,
  height: 220,
  zIndex: 1,
  createdAt: '2026-12-27T00:00:00.000Z',
};

describe('VisionBoard persistence behavior', () => {
  it('writes image position once after drag ends, not on every pointer move', async () => {
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    const { container } = render(
      <VisionBoard images={[image]} imageUrls={{ 'image-1': '/image.jpg' }}
        onAdd={vi.fn()} onUpdate={onUpdate} onDelete={vi.fn()} />,
    );

    const board = container.querySelector('.touch-none') as HTMLDivElement;
    const card = screen.getByAltText('Mục tiêu').closest('.group') as HTMLDivElement;
    vi.spyOn(board, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, right: 400, bottom: 420, width: 400, height: 420,
      toJSON: () => ({}),
    });

    fireEvent.pointerDown(card, { pointerId: 1, clientX: 80, clientY: 126 });
    const dispatchPointerMove = (clientX: number, clientY: number) => {
      const event = new Event('pointermove', { bubbles: true });
      Object.defineProperty(event, 'clientX', { value: clientX });
      Object.defineProperty(event, 'clientY', { value: clientY });
      fireEvent(board, event);
    };
    dispatchPointerMove(160, 210);
    dispatchPointerMove(200, 252);

    expect(onUpdate).not.toHaveBeenCalled();
    fireEvent.pointerUp(board, { pointerId: 1 });

    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(onUpdate).toHaveBeenCalledWith('image-1', { positionX: 50, positionY: 60 });
  });

  it('saves a caption only when the input loses focus', async () => {
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    render(
      <VisionBoard images={[image]} imageUrls={{}} onAdd={vi.fn()} onUpdate={onUpdate} onDelete={vi.fn()} />,
    );
    const caption = screen.getByPlaceholderText('Chú thích...');
    fireEvent.change(caption, { target: { value: 'Ước mơ mới' } });
    expect(onUpdate).not.toHaveBeenCalled();

    fireEvent.blur(caption);
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith('image-1', { caption: 'Ước mơ mới' }));
  });

  it('shows upload errors instead of creating an unhandled rejected promise', async () => {
    const onAdd = vi.fn().mockRejectedValue(new Error('Không tải được ảnh.'));
    const { container } = render(
      <VisionBoard images={[]} imageUrls={{}} onAdd={onAdd} onUpdate={vi.fn()} onDelete={vi.fn()} />,
    );
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [new File(['x'], 'image.png', { type: 'image/png' })] } });

    expect(await screen.findByText('Không tải được ảnh.')).toBeTruthy();
  });
});
