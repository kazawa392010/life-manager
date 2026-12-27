import { useEffect, useState } from 'react';
import { Heart, Save } from 'lucide-react';
import { useMotivation } from '../features/motivation/useMotivation';
import { VisionBoard } from '../features/motivation/VisionBoard';
import type { MotivationProfile } from '../types';

const FIELDS: { key: keyof MotivationProfile; label: string; placeholder: string }[] = [
  { key: 'ultimateDream', label: 'Ước mơ cuối cùng trong cuộc sống', placeholder: 'Điều bạn thực sự muốn đạt được...' },
  { key: 'whoIWantToBecome', label: 'Mình muốn trở thành người như thế nào', placeholder: '' },
  { key: 'biggestGoal', label: 'Mục tiêu lớn nhất', placeholder: '' },
  { key: 'reasonsToKeepGoing', label: 'Những lý do khiến mình muốn cố gắng', placeholder: '' },
  { key: 'coreValues', label: 'Những giá trị cá nhân quan trọng', placeholder: '' },
  { key: 'remindersToSelf', label: 'Những điều muốn nhắc nhở bản thân', placeholder: '' },
];

export default function MotivationPage() {
  const { profile, images, imageUrls, loading, error, updateProfile, addImage, updateImage, deleteImage } =
    useMotivation();
  const [draft, setDraft] = useState<MotivationProfile | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (profile) setDraft(profile);
  }, [profile]);

  async function handleSave() {
    if (!draft) return;
    await updateProfile(draft);
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="page-title flex items-center gap-2">
          <Heart className="h-6 w-6 text-accent2" /> Động lực
        </h1>
        <p className="text-sm text-muted">Không gian riêng để bạn nhớ vì sao mình bắt đầu.</p>
      </header>

      {error && <p className="text-sm text-danger">{error}</p>}
      {loading && !draft && <p className="text-sm text-muted">Đang tải...</p>}

      <div className={`motivation-layout ${draft ? "has-profile" : "solo-board"}`}>
      {draft && (
        <div className="card space-y-4 p-5">
          {FIELDS.map(({ key, label, placeholder }) => (
            <div key={key}>
              <label className="mb-1 block text-sm font-medium">{label}</label>
              <textarea
                className="input"
                rows={2}
                placeholder={placeholder}
                value={draft[key] as string}
                onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
              />
            </div>
          ))}
          <button className="btn-primary" onClick={handleSave}>
            <Save className="h-4 w-4" /> {saved ? 'Đã lưu!' : 'Lưu hồ sơ động lực'}
          </button>
        </div>
      )}

      <VisionBoard images={images} imageUrls={imageUrls} onAdd={addImage} onUpdate={updateImage} onDelete={deleteImage} />
      </div>
    </div>
  );
}
