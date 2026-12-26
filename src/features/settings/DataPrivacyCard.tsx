import { useState } from 'react';
import { Download, Loader2, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';

const CONFIRM_PHRASE = 'XÓA';

/** Settings section for feature_phase4_data_export_delete: export every row
 * this user owns as a downloadable JSON file, or permanently delete it all.
 * See DataClient.exportUserData / deleteAllUserData for exactly what each
 * mode does and does not cover (e.g. the Supabase auth account itself is
 * NOT deleted — only the data rows and files it owns). */
export function DataPrivacyCard() {
  const { user, dataClient, isSupabaseConfigured, signOut } = useApp();
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function handleExport() {
    if (!user) return;
    setExporting(true);
    setError(null);
    try {
      const data = await dataClient.exportUserData(user.id);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `hanh-trinh-du-lieu-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setExporting(false);
    }
  }

  async function handleDelete() {
    if (!user || confirmText !== CONFIRM_PHRASE) return;
    setDeleting(true);
    setError(null);
    try {
      await dataClient.deleteAllUserData(user.id);
      setDone(true);
      setConfirmOpen(false);
      // Give the person a moment to read the confirmation before the app
      // signs them out and drops them back to the auth screen.
      setTimeout(() => void signOut(), 1500);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setDeleting(false);
    }
  }

  return (
    <section className="card space-y-3 p-5">
      <h2 className="text-base font-bold tracking-tight">Dữ liệu cá nhân</h2>
      <p className="text-xs text-muted">
        Xuất toàn bộ dữ liệu của bạn (công việc, mục tiêu, động lực, lịch sử, thông báo...) thành một file JSON, hoặc
        xóa vĩnh viễn toàn bộ dữ liệu khỏi {isSupabaseConfigured ? 'Supabase' : 'trình duyệt này'}.
      </p>

      <button className="btn-secondary w-full" disabled={exporting} onClick={handleExport}>
        {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
        Xuất dữ liệu (JSON)
      </button>

      {!confirmOpen ? (
        <button className="btn-danger w-full" onClick={() => setConfirmOpen(true)}>
          <Trash2 className="h-4 w-4" /> Xóa toàn bộ dữ liệu
        </button>
      ) : (
        <div className="space-y-2 rounded-xl border border-danger/40 bg-danger/5 p-3">
          <p className="text-sm font-medium text-danger">
            Hành động này xóa vĩnh viễn toàn bộ công việc, mục tiêu, động lực, lịch sử và cài đặt của bạn — không thể
            hoàn tác.
          </p>
          {isSupabaseConfigured && (
            <p className="text-xs text-muted">
              Lưu ý: tài khoản đăng nhập của bạn vẫn tồn tại, nhưng sẽ không còn dữ liệu nào gắn với tài khoản đó.
            </p>
          )}
          <p className="text-xs text-muted">
            Gõ <strong>{CONFIRM_PHRASE}</strong> để xác nhận.
          </p>
          <input
            className="input"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={CONFIRM_PHRASE}
          />
          <div className="flex gap-2">
            <button className="btn-ghost flex-1" onClick={() => { setConfirmOpen(false); setConfirmText(''); }}>
              Hủy
            </button>
            <button
              className="btn-danger flex-1"
              disabled={confirmText !== CONFIRM_PHRASE || deleting}
              onClick={handleDelete}
            >
              {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Xác nhận xóa
            </button>
          </div>
        </div>
      )}

      {done && <p className="text-sm text-success">Đã xóa dữ liệu. Đang đăng xuất…</p>}
      {error && <p className="text-sm text-danger">{error}</p>}
    </section>
  );
}
