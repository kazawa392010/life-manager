import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import type { MotivationImage } from '../../types';

type DragState = { id: string; x: number; y: number };

export function VisionBoard({
  images,
  imageUrls,
  onAdd,
  onUpdate,
  onDelete,
}: {
  images: MotivationImage[];
  imageUrls: Record<string, string>;
  onAdd: (file: File, caption: string) => Promise<void> | void;
  onUpdate: (id: string, patch: Partial<MotivationImage>) => Promise<void> | void;
  onDelete: (id: string) => Promise<void> | void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [captions, setCaptions] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCaptions((previous) => {
      const next: Record<string, string> = {};
      for (const image of images) next[image.id] = previous[image.id] ?? image.caption;
      return next;
    });
  }, [images]);

  async function persistUpdate(id: string, patch: Partial<MotivationImage>) {
    try {
      await onUpdate(id, patch);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function handleFile(file: File | null) {
    if (!file) return;
    try {
      await onAdd(file, '');
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      // Permit selecting the same file again after a failed or successful upload.
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function handlePointerDown(id: string, e: React.PointerEvent<HTMLDivElement>) {
    // Buttons and caption inputs inside a card should not start a drag.
    if ((e.target as HTMLElement).closest('button, input')) return;
    const image = images.find((item) => item.id === id);
    if (!image) return;
    e.preventDefault();
    setDrag({ id, x: image.positionX, y: image.positionY });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Pointer capture is not available in every embedded browser.
    }
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!drag || !boardRef.current) return;
    const rect = boardRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    if (!Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setDrag((current) => (current ? { ...current, x, y } : null));
  }

  function handlePointerUp() {
    if (!drag) return;
    const finalPosition = drag;
    setDrag(null);
    const original = images.find((item) => item.id === finalPosition.id);
    if (
      original &&
      (original.positionX !== finalPosition.x || original.positionY !== finalPosition.y)
    ) {
      // Persist once at the end of the gesture, not on every pointer move.
      void persistUpdate(finalPosition.id, {
        positionX: finalPosition.x,
        positionY: finalPosition.y,
      });
    }
  }

  function saveCaption(id: string) {
    const image = images.find((item) => item.id === id);
    const caption = captions[id] ?? image?.caption ?? '';
    if (image && caption !== image.caption) void persistUpdate(id, { caption });
  }

  async function deleteImage(id: string) {
    try {
      await onDelete(id);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="section-label text-muted">Vision Board</h2>
        <button className="btn-secondary" onClick={() => fileInputRef.current?.click()}>
          <Upload className="h-4 w-4" /> Thêm ảnh
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => void handleFile(e.target.files?.[0] ?? null)}
        />
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}

      <div
        ref={boardRef}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="card relative h-[420px] w-full overflow-hidden bg-gradient-to-br from-surface to-surface2 touch-none"
      >
        {images.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted">
            <Plus className="h-6 w-6" />
            Chưa có ảnh động lực nào. Thêm ảnh để xây dựng bảng tầm nhìn của bạn.
          </div>
        )}
        {images.map((image) => {
          const isDragging = drag?.id === image.id;
          return (
            <div
              key={image.id}
              onPointerDown={(e) => handlePointerDown(image.id, e)}
              className="group absolute flex cursor-grab flex-col items-center active:cursor-grabbing"
              style={{
                left: `${isDragging ? drag.x : image.positionX}%`,
                top: `${isDragging ? drag.y : image.positionY}%`,
                width: image.width,
                zIndex: image.zIndex,
                transform: 'translate(-50%, -50%)',
              }}
            >
              <div className="relative overflow-hidden rounded-xl border-2 border-surface shadow-lg">
                {imageUrls[image.id] ? (
                  <img src={imageUrls[image.id]} alt={image.caption || 'Ảnh động lực'} className="h-40 w-full object-cover" draggable={false} />
                ) : (
                  <div className="h-40 w-full bg-surface2" />
                )}
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => void deleteImage(image.id)}
                  className="absolute right-1 top-1 rounded-full bg-black/50 p-1 text-white opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100"
                  aria-label="Xóa ảnh"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <input
                className="mt-1 w-full rounded bg-surface/80 px-1.5 py-0.5 text-center text-xs"
                value={captions[image.id] ?? image.caption}
                placeholder="Chú thích..."
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) => setCaptions((previous) => ({ ...previous, [image.id]: e.target.value }))}
                onBlur={() => saveCaption(image.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
              />
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted">Mẹo: kéo thả ảnh để sắp xếp lại vị trí trên bảng.</p>
    </div>
  );
}
