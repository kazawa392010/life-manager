import { useRef, useState } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import type { MotivationImage } from '../../types';

export function VisionBoard({
  images,
  imageUrls,
  onAdd,
  onUpdate,
  onDelete,
}: {
  images: MotivationImage[];
  imageUrls: Record<string, string>;
  onAdd: (file: File, caption: string) => void;
  onUpdate: (id: string, patch: Partial<MotivationImage>) => void;
  onDelete: (id: string) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleFile(f: File | null) {
    if (!f) return;
    try {
      onAdd(f, '');
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  function handlePointerDown(id: string, e: React.PointerEvent) {
    e.preventDefault();
    setDragId(id);
  }

  function handlePointerMove(e: React.PointerEvent) {
    if (!dragId || !boardRef.current) return;
    const rect = boardRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    onUpdate(dragId, { positionX: x, positionY: y });
  }

  function handlePointerUp() {
    setDragId(null);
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
          onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
        />
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}

      <div
        ref={boardRef}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className="card relative h-[420px] w-full overflow-hidden bg-gradient-to-br from-surface to-surface2 touch-none"
      >
        {images.length === 0 && (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-muted">
            <Plus className="h-6 w-6" />
            Chưa có ảnh động lực nào. Thêm ảnh để xây dựng bảng tầm nhìn của bạn.
          </div>
        )}
        {images.map((img) => (
          <div
            key={img.id}
            onPointerDown={(e) => handlePointerDown(img.id, e)}
            className="group absolute flex cursor-grab flex-col items-center active:cursor-grabbing"
            style={{
              left: `${img.positionX}%`,
              top: `${img.positionY}%`,
              width: img.width,
              zIndex: img.zIndex,
              transform: 'translate(-50%, -50%)',
            }}
          >
            <div className="relative overflow-hidden rounded-xl border-2 border-surface shadow-lg">
              {imageUrls[img.id] ? (
                <img src={imageUrls[img.id]} alt={img.caption || 'Ảnh động lực'} className="h-40 w-full object-cover" draggable={false} />
              ) : (
                <div className="h-40 w-full bg-surface2" />
              )}
              <button
                onClick={(e) => { e.stopPropagation(); onDelete(img.id); }}
                className="absolute right-1 top-1 rounded-full bg-black/50 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <input
              className="mt-1 w-full rounded bg-surface/80 px-1.5 py-0.5 text-center text-xs"
              value={img.caption}
              placeholder="Chú thích..."
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => onUpdate(img.id, { caption: e.target.value })}
            />
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">Mẹo: kéo thả ảnh để sắp xếp lại vị trí trên bảng.</p>
    </div>
  );
}
