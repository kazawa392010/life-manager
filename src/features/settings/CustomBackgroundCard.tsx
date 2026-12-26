import { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Loader2, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { compressImageFile } from '../../lib/imageCompression';
import type { CustomBackgroundSettings } from '../../types';

const DEFAULT_BACKGROUND: CustomBackgroundSettings = {
  storagePath: null,
  positionX: 50,
  positionY: 50,
  scale: 1,
  blurPx: 0,
  overlayOpacity: 0.35,
};

/** Settings section for feature_phase4_custom_background: upload an image,
 * then adjust position/scale/blur/overlay — the data model already existed
 * (UserPreferences.customBackground), only this UI was missing. */
export function CustomBackgroundCard() {
  const { user, preferences, updatePreferences, dataClient } = useApp();
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const background = preferences?.customBackground ?? null;
  const storagePath = background?.storagePath ?? null;

  useEffect(() => {
    if (!storagePath) {
      setPreviewUrl(null);
      return;
    }
    let cancelled = false;
    dataClient
      .getCustomBackgroundUrl(storagePath)
      .then((url) => {
        if (!cancelled) setPreviewUrl(url || null);
      })
      .catch(() => {
        if (!cancelled) setPreviewUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [dataClient, storagePath]);

  if (!preferences) return null;

  async function handleFile(file: File | null) {
    if (!file || !user) return;
    setBusy(true);
    setError(null);
    try {
      const compressed = await compressImageFile(file);
      const newPath = await dataClient.uploadCustomBackground(user.id, compressed);
      const previousPath = storagePath;
      await updatePreferences({
        theme: 'custom',
        customBackground: { ...DEFAULT_BACKGROUND, ...background, storagePath: newPath },
      });
      // Best-effort cleanup of the replaced file — never blocks the UI on failure.
      if (previousPath && previousPath !== newPath) {
        dataClient.deleteCustomBackground(previousPath).catch(() => undefined);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function patchBackground(patch: Partial<CustomBackgroundSettings>) {
    if (!background) return;
    await updatePreferences({ customBackground: { ...background, ...patch } });
  }

  async function removeBackground() {
    if (!storagePath || !preferences) return;
    const fallbackTheme = preferences.theme;
    setBusy(true);
    try {
      await updatePreferences({
        theme: fallbackTheme === 'custom' ? 'ocean' : fallbackTheme,
        customBackground: null,
      });
      await dataClient.deleteCustomBackground(storagePath);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card space-y-3 p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold tracking-tight">Ảnh nền tùy chỉnh</h2>
        {preferences.theme === 'custom' && (
          <span className="rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent">Đang dùng</span>
        )}
      </div>
      <p className="text-xs text-muted">
        Tải lên ảnh của riêng bạn thay cho 4 giao diện có sẵn. Ảnh được nén tự động trước khi tải lên.
      </p>

      {previewUrl && (
        <div className="relative h-32 w-full overflow-hidden rounded-xl border border-border">
          <img
            src={previewUrl}
            alt="Ảnh nền tùy chỉnh"
            className="h-full w-full object-cover"
            style={{
              objectPosition: `${background?.positionX ?? 50}% ${background?.positionY ?? 50}%`,
              filter: background?.blurPx ? `blur(${background.blurPx}px)` : undefined,
            }}
          />
          <div className="absolute inset-0 bg-black" style={{ opacity: background?.overlayOpacity ?? 0 }} />
        </div>
      )}

      <div className="flex gap-2">
        <button type="button" className="btn-secondary flex-1" disabled={busy} onClick={() => fileInputRef.current?.click()}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
          {storagePath ? 'Đổi ảnh khác' : 'Tải ảnh lên'}
        </button>
        {storagePath && (
          <button type="button" className="btn-danger" disabled={busy} onClick={removeBackground} aria-label="Gỡ ảnh nền">
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
      />

      {error && <p className="text-sm text-danger">{error}</p>}

      {background && storagePath && (
        <div className="space-y-3 border-t border-border pt-3">
          {preferences.theme !== 'custom' && (
            <button className="btn-secondary w-full" onClick={() => updatePreferences({ theme: 'custom' })}>
              Dùng ảnh nền này làm giao diện
            </button>
          )}
          <SliderRow
            label="Vị trí ngang"
            value={background.positionX}
            min={0}
            max={100}
            onChange={(v) => patchBackground({ positionX: v })}
          />
          <SliderRow
            label="Vị trí dọc"
            value={background.positionY}
            min={0}
            max={100}
            onChange={(v) => patchBackground({ positionY: v })}
          />
          <SliderRow
            label="Phóng to"
            value={background.scale}
            min={1}
            max={2}
            step={0.05}
            display={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => patchBackground({ scale: v })}
          />
          <SliderRow
            label="Độ mờ (blur)"
            value={background.blurPx}
            min={0}
            max={20}
            display={(v) => `${v}px`}
            onChange={(v) => patchBackground({ blurPx: v })}
          />
          <SliderRow
            label="Lớp phủ tối"
            value={background.overlayOpacity}
            min={0}
            max={0.9}
            step={0.05}
            display={(v) => `${Math.round(v * 100)}%`}
            onChange={(v) => patchBackground({ overlayOpacity: v })}
          />
        </div>
      )}
    </section>
  );
}

function SliderRow({
  label,
  value,
  min,
  max,
  step = 1,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  display?: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <label>{label}</label>
        <span className="text-muted">{display ? display(value) : value}</span>
      </div>
      <input
        type="range"
        className="w-full"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}
