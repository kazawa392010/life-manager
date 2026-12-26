import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { compressImageFile } from '../../lib/imageCompression';
import type { MotivationImage, MotivationProfile } from '../../types';

export function useMotivation() {
  const { dataClient, user } = useApp();
  const [profile, setProfile] = useState<MotivationProfile | null>(null);
  const [images, setImages] = useState<MotivationImage[]>([]);
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [p, imgs] = await Promise.all([
        dataClient.getMotivationProfile(user.id),
        dataClient.listMotivationImages(user.id),
      ]);
      setProfile(p);
      setImages(imgs);
      const urls = await Promise.all(imgs.map(async (img) => [img.id, await dataClient.getMotivationImageUrl(img)] as const));
      setImageUrls(Object.fromEntries(urls));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [dataClient, user]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function updateProfile(patch: Partial<MotivationProfile>) {
    if (!user) return;
    const next = await dataClient.updateMotivationProfile(user.id, patch);
    setProfile(next);
  }

  async function addImage(file: File, caption: string) {
    if (!user) return;
    const compressed = await compressImageFile(file);
    await dataClient.addMotivationImage(user.id, compressed, caption);
    await refresh();
  }

  async function updateImage(id: string, patch: Partial<MotivationImage>) {
    await dataClient.updateMotivationImage(id, patch);
    await refresh();
  }

  async function deleteImage(id: string) {
    await dataClient.deleteMotivationImage(id);
    await refresh();
  }

  return { profile, images, imageUrls, loading, error, refresh, updateProfile, addImage, updateImage, deleteImage };
}
