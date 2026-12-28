import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, Upload } from 'lucide-react';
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
  onAdd: (file: File, caption: string) => Promise<void> | void;
  onUpdate: (id: string, patch: Partial<MotivationImage>) => Promise<void> | void;
  onDelete: (id: string) => Promise<void> | void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [captions, setCaptions] = useState<Record<string, string>>({});
  const [imagePositions, setImagePositions] = useState<Record<string, { x: number; y: number }>>({});
  const [fitModes, setFitModes] = useState<Record<string, 'contain' | 'cover'>>({});
  const [savingPositionId, setSavingPositionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [movingImageId, setMovingImageId] = useState<string | null>(null);

  const orderedImages = [...images].sort(
    (a, b) => a.zIndex - b.zIndex || a.createdAt.localeCompare(b.createdAt),
  );

  useEffect(() => {
    setCaptions((previous) => {
      const next: Record<string, string> = {};
      for (const image of images) next[image.id] = previous[image.id] ?? image.caption;
      return next;
    });
    setImagePositions((previous) => Object.fromEntries(
      images.map((image) => [
        image.id,
        previous[image.id] ?? { x: image.positionX ?? 50, y: image.positionY ?? 50 },
      ]),
    ));
    setFitModes((previous) => {
      const next: Record<string, 'contain' | 'cover'> = {};
      for (const image of images) next[image.id] = previous[image.id] ?? 'contain';
      return next;
    });
  }, [images]);

  async function handleFile(file: File | null) {
    if (!file) return;
    try {
      await onAdd(file, '');
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function moveImage(id: string, direction: -1 | 1) {
    if (movingImageId) return;
    const index = orderedImages.findIndex((image) => image.id === id);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= orderedImages.length) return;

    const current = orderedImages[index];
    const target = orderedImages[targetIndex];
    setMovingImageId(id);
    try {
      await onUpdate(current.id, { zIndex: targetIndex + 1 });
      await onUpdate(target.id, { zIndex: index + 1 });
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setMovingImageId(null);
    }
  }

  function saveCaption(id: string) {
    const image = images.find((item) => item.id === id);
    const caption = captions[id] ?? image?.caption ?? '';
    if (image && caption !== image.caption) {
      void Promise.resolve(onUpdate(id, { caption })).then(
        () => setError(null),
        (e: unknown) => setError(e instanceof Error ? e.message : String(e)),
      );
    }
  }

  function changeImagePosition(id: string, axis: 'x' | 'y', value: number) {
    setImagePositions((previous) => ({
      ...previous,
      [id]: { ...(previous[id] ?? { x: 50, y: 50 }), [axis]: value },
    }));
  }

  async function saveImagePosition(id: string) {
    const image = images.find((item) => item.id === id);
    const position = imagePositions[id];
    if (!image || !position || savingPositionId) return;
    if (position.x === image.positionX && position.y === image.positionY) return;

    setSavingPositionId(id);
    try {
      await onUpdate(id, { positionX: position.x, positionY: position.y });
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSavingPositionId(null);
    }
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
    <section className="min-w-0 space-y-4" aria-labelledby="vision-board-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="vision-board-heading" className="section-label text-muted">Bảng hình ảnh động lực</h2>
          <p className="mt-1 text-xs text-muted">Ảnh hiển thị lớn, đổi thứ tự và căn điểm nhìn ngay trong từng khung.</p>
        </div>
        <button className="btn-primary shrink-0" type="button" onClick={() => fileInputRef.current?.click()}>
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

      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      {orderedImages.length === 0 ? (
        <div className="card flex min-h-64 flex-col items-center justify-center gap-3 p-6 text-center">
          <span className="rounded-2xl bg-surface2 p-4 text-muted"><Plus className="h-7 w-7" /></span>
          <p className="font-medium">Chưa có ảnh động lực</p>
          <p className="max-w-sm text-sm text-muted">Thêm ảnh về mục tiêu, ước mơ hoặc những điều bạn muốn hướng tới.</p>
          <button className="btn-secondary" type="button" onClick={() => fileInputRef.current?.click()}>Chọn ảnh đầu tiên</button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {orderedImages.map((image, index) => (
            <article key={image.id} className="card min-w-0 overflow-hidden p-3 sm:p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-muted">Ảnh {index + 1}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    className="btn-ghost !p-2"
                    aria-label="Đưa ảnh lên trước"
                    title="Đưa ảnh lên trước"
                    disabled={index === 0 || movingImageId !== null}
                    onClick={() => void moveImage(image.id, -1)}
                  >
                    <ArrowUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    className="btn-ghost !p-2"
                    aria-label="Đưa ảnh xuống sau"
                    title="Đưa ảnh xuống sau"
                    disabled={index === orderedImages.length - 1 || movingImageId !== null}
                    onClick={() => void moveImage(image.id, 1)}
                  >
                    <ArrowDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    className="btn-ghost !p-2 text-danger"
                    aria-label="Xóa ảnh"
                    title="Xóa ảnh"
                    onClick={() => void deleteImage(image.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-xl bg-surface2">
                {imageUrls[image.id] ? (
                  <img
                    src={imageUrls[image.id]}
                    alt={image.caption || 'Ảnh động lực'}
                    className={`h-full w-full ${fitModes[image.id] === 'cover' ? 'object-cover' : 'object-contain'}`}
                    style={{ objectPosition: `${(imagePositions[image.id] ?? { x: image.positionX, y: image.positionY }).x}% ${(imagePositions[image.id] ?? { x: image.positionX, y: image.positionY }).y}%` }}
                    loading="lazy"
                    draggable={false}
                  />
                ) : (
                  <span className="text-sm text-muted">Đang tải ảnh...</span>
                )}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2" aria-label={`Chế độ hiển thị ảnh ${index + 1}`}>
                <span className="mr-1 text-xs font-medium text-muted">Khung ảnh:</span>
                <button
                  type="button"
                  aria-pressed={(fitModes[image.id] ?? 'contain') === 'contain'}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium ${(fitModes[image.id] ?? 'contain') === 'contain' ? 'bg-accent text-white' : 'bg-surface2 text-muted'}`}
                  onClick={() => setFitModes((previous) => ({ ...previous, [image.id]: 'contain' }))}
                >
                  Hiện đầy đủ
                </button>
                <button
                  type="button"
                  aria-pressed={fitModes[image.id] === 'cover'}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium ${fitModes[image.id] === 'cover' ? 'bg-accent text-white' : 'bg-surface2 text-muted'}`}
                  onClick={() => setFitModes((previous) => ({ ...previous, [image.id]: 'cover' }))}
                >
                  Lấp khung
                </button>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block text-xs font-medium text-muted">
                  Căn ngang · {(imagePositions[image.id] ?? { x: image.positionX, y: image.positionY }).x}%
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    aria-label={`Căn ngang ảnh ${index + 1}`}
                    className="mt-2 w-full"
                    value={(imagePositions[image.id] ?? { x: image.positionX, y: image.positionY }).x}
                    onChange={(e) => changeImagePosition(image.id, 'x', Number(e.target.value))}
                  />
                </label>
                <label className="block text-xs font-medium text-muted">
                  Căn dọc · {(imagePositions[image.id] ?? { x: image.positionX, y: image.positionY }).y}%
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    aria-label={`Căn dọc ảnh ${index + 1}`}
                    className="mt-2 w-full"
                    value={(imagePositions[image.id] ?? { x: image.positionX, y: image.positionY }).y}
                    onChange={(e) => changeImagePosition(image.id, 'y', Number(e.target.value))}
                  />
                </label>
              </div>
              {imagePositions[image.id] &&
                (imagePositions[image.id].x !== image.positionX || imagePositions[image.id].y !== image.positionY) && (
                  <button
                    type="button"
                    className="btn-secondary mt-2 w-full"
                    disabled={savingPositionId !== null}
                    onClick={() => void saveImagePosition(image.id)}
                  >
                    {savingPositionId === image.id ? 'Đang lưu căn chỉnh...' : `Lưu căn chỉnh ảnh ${index + 1}`}
                  </button>
                )}

              <label className="mt-3 block text-xs font-medium text-muted" htmlFor={`motivation-caption-${image.id}`}>
                Chú thích
              </label>
              <input
                id={`motivation-caption-${image.id}`}
                className="input mt-1"
                value={captions[image.id] ?? image.caption}
                placeholder="Ví dụ: Mục tiêu mình đang hướng tới..."
                onChange={(e) => setCaptions((previous) => ({ ...previous, [image.id]: e.target.value }))}
                onBlur={() => saveCaption(image.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
              />
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
