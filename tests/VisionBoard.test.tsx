import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { VisionBoard } from '../src/features/motivation/VisionBoard';
import type { MotivationImage } from '../src/types';

const image = (id: string, zIndex: number, caption: string): MotivationImage => ({
  id,
  userId: 'user-1',
  storagePath: `motivation/${id}`,
  caption,
  positionX: 50,
  positionY: 50,
  width: 640,
  height: 480,
  zIndex,
  createdAt: `2026-12-27T00:00:0${zIndex}.000Z`,
});

describe('VisionBoard', () => {
  it('renders large responsive image cards and does not crop uploaded images', () => {
    render(
      <VisionBoard images={[image('image-1', 1, 'Mục tiêu')]} imageUrls={{ 'image-1': '/image.jpg' }}
        onAdd={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />,
    );

    expect(screen.getByAltText('Mục tiêu').className).toContain('object-contain');
    expect(screen.getByText('Ảnh 1')).toBeTruthy();
    expect(screen.getByLabelText('Chú thích')).toBeTruthy();
  });

  it('swaps saved image order when the user presses move up', async () => {
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    render(
      <VisionBoard
        images={[image('image-1', 1, 'Ảnh một'), image('image-2', 2, 'Ảnh hai')]}
        imageUrls={{}}
        onAdd={vi.fn()}
        onUpdate={onUpdate}
        onDelete={vi.fn()}
      />,
    );

    fireEvent.click(screen.getAllByLabelText('Đưa ảnh lên trước')[1]);
    await waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(2));
    expect(onUpdate).toHaveBeenNthCalledWith(1, 'image-2', { zIndex: 1 });
    expect(onUpdate).toHaveBeenNthCalledWith(2, 'image-1', { zIndex: 2 });
  });

  it('lets the user move the image focal point and save its position', async () => {
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    render(
      <VisionBoard images={[image('image-1', 1, 'Mục tiêu')]} imageUrls={{ 'image-1': '/image.jpg' }}
        onAdd={vi.fn()} onUpdate={onUpdate} onDelete={vi.fn()} />,
    );

    fireEvent.change(screen.getByLabelText('Căn ngang ảnh 1'), { target: { value: '72' } });
    fireEvent.change(screen.getByLabelText('Căn dọc ảnh 1'), { target: { value: '35' } });
    expect((screen.getByAltText('Mục tiêu') as HTMLImageElement).style.objectPosition).toBe('72% 35%');

    fireEvent.click(screen.getByRole('button', { name: 'Lưu căn chỉnh ảnh 1' }));
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith('image-1', { positionX: 72, positionY: 35 }));
  });

  it('allows filling the image frame when the user prefers a cropped view', () => {
    render(
      <VisionBoard images={[image('image-1', 1, 'Mục tiêu')]} imageUrls={{ 'image-1': '/image.jpg' }}
        onAdd={vi.fn()} onUpdate={vi.fn()} onDelete={vi.fn()} />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Lấp khung' }));
    expect(screen.getByAltText('Mục tiêu').className).toContain('object-cover');
  });

  it('saves a caption only when the input loses focus', async () => {
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    render(
      <VisionBoard images={[image('image-1', 1, 'Mục tiêu')]} imageUrls={{}}
        onAdd={vi.fn()} onUpdate={onUpdate} onDelete={vi.fn()} />,
    );
    const caption = screen.getByPlaceholderText('Ví dụ: Mục tiêu mình đang hướng tới...');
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
