import { Info } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export function DemoBanner() {
  const { isSupabaseConfigured } = useApp();
  if (isSupabaseConfigured) return null;

  return (
    <div className="flex items-start gap-2 border-b border-warning/30 bg-warning/10 px-4 py-2 text-xs text-warning md:px-6">
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>
        Chế độ demo: dữ liệu (công việc, mục tiêu, ảnh...) chỉ được lưu trên trình duyệt này, chưa đồng bộ lên máy
        chủ. Kết nối Supabase để lưu trữ thật và dùng trên nhiều thiết bị — xem DEPLOYMENT.md.
      </span>
    </div>
  );
}
