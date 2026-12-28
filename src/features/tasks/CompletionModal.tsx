import { useEffect, useRef, useState } from 'react';
import { Camera, Image as ImageIcon, Loader2 } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { useApp } from '../../context/AppContext';
import { DEFAULT_TIMEZONE, nowISO, timeHHMMInTimezone, todayISODate } from '../../lib/dates';
import { isReportDeadlineClosed, reportDeadlineMessage } from '../../lib/occurrenceStatus';
import { compressImageFile } from '../../lib/imageCompression';
import type { OccurrenceWithTask } from './useTaskBoard';

export function CompletionModal({
  occurrence,
  onClose,
  onSaved,
}: {
  occurrence: OccurrenceWithTask;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { dataClient, user, preferences } = useApp();
  const [note, setNote] = useState(occurrence.note ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const evidenceRequired = occurrence.evidenceRequired;

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  async function handleFile(f: File | null) {
    if (!f) {
      setFile(null);
      setPreviewUrl(null);
      setError(null);
      return;
    }
    try {
      // Compress before preview so the preview matches the uploaded file.
      const compressed = await compressImageFile(f);
      setFile(compressed);
      setPreviewUrl(URL.createObjectURL(compressed));
      setError(null);
    } catch (err) {
      setFile(null);
      setPreviewUrl(null);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (cameraInputRef.current) cameraInputRef.current.value = '';
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function finalize(status: 'completed' | 'skipped' | 'postponed') {
    if (!user) return;
    const timezone = preferences?.timezone ?? DEFAULT_TIMEZONE;
    const reportDeadline = occurrence.reportDeadline !== undefined
      ? occurrence.reportDeadline ?? undefined
      : occurrence.task.recurrence.dailyDueTime;
    const now = new Date();
    if (isReportDeadlineClosed(
      occurrence.occurrenceDate,
      todayISODate(timezone),
      reportDeadline,
      timeHHMMInTimezone(now, timezone),
    )) {
      setError(reportDeadlineMessage(reportDeadline));
      return;
    }
    if (status === 'completed' && evidenceRequired && !file) {
      setError('Công việc này yêu cầu ảnh minh chứng trước khi xác nhận hoàn thành.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      // Evidence must be stored before the occurrence is marked completed —
      // we never show success before the database confirms the write.
      if (file) {
        await dataClient.uploadEvidence(occurrence.id, user.id, file, note);
      }
      const now = nowISO();
      await dataClient.updateOccurrence(occurrence.id, {
        status,
        note,
        actualEnd: status === 'completed' ? now : occurrence.actualEnd,
        actualStart: occurrence.actualStart ?? (status === 'completed' ? now : occurrence.actualStart),
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={occurrence.task.title} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-muted">{occurrence.task.description}</p>

        <div>
          <label className="mb-1 block text-sm font-medium">Ghi chú kết quả</label>
          <textarea
            className="input"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Bạn đã làm được gì? Có gì cần lưu ý không?"
          />
        </div>

        <div>
          <label className="mb-1 flex items-center gap-2 text-sm font-medium">
            Ảnh minh chứng {evidenceRequired && <span className="text-danger">(bắt buộc)</span>}
          </label>
          {previewUrl ? (
            <div className="relative mb-2 overflow-hidden rounded-xl border border-border">
              <img src={previewUrl} alt="Xem trước ảnh minh chứng" className="max-h-56 w-full object-cover" />
            </div>
          ) : null}
          <div className="flex gap-2">
            <button type="button" className="btn-secondary flex-1" onClick={() => cameraInputRef.current?.click()}>
              <Camera className="h-4 w-4" /> Chụp ảnh
            </button>
            <button type="button" className="btn-secondary flex-1" onClick={() => fileInputRef.current?.click()}>
              <ImageIcon className="h-4 w-4" /> Chọn ảnh
            </button>
          </div>
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => void handleFile(e.target.files?.[0] ?? null)}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
          />
        </div>

        {error && <p className="text-sm text-danger">{error}</p>}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button type="button" className="btn-ghost" disabled={busy} onClick={() => finalize('postponed')}>
            Hoãn lại
          </button>
          <button type="button" className="btn-ghost" disabled={busy} onClick={() => finalize('skipped')}>
            Bỏ qua
          </button>
          <button type="button" className="btn-primary" disabled={busy} onClick={() => finalize('completed')}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Xác nhận hoàn thành
          </button>
        </div>
      </div>
    </Modal>
  );
}
