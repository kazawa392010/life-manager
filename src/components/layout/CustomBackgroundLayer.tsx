import { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import type { CustomBackgroundSettings } from '../../types';

/** Theme 'custom' counterpart to SceneDecor — renders the user's own
 * uploaded image instead of a decorative SVG, laid out per
 * UserPreferences.customBackground (feature_phase4_custom_background). */
export function CustomBackgroundLayer({ settings }: { settings: CustomBackgroundSettings }) {
  const { dataClient } = useApp();
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!settings.storagePath) {
      setUrl(null);
      return;
    }
    let cancelled = false;
    dataClient
      .getCustomBackgroundUrl(settings.storagePath)
      .then((u) => {
        if (!cancelled) setUrl(u || null);
      })
      .catch(() => {
        if (!cancelled) setUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [dataClient, settings.storagePath]);

  if (!url) return null;

  return (
    <div className="fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      <div
        className="absolute inset-0 bg-cover bg-no-repeat"
        style={{
          backgroundImage: `url(${url})`,
          backgroundPosition: `${settings.positionX}% ${settings.positionY}%`,
          transform: `scale(${Math.max(1, settings.scale)})`,
          filter: settings.blurPx > 0 ? `blur(${settings.blurPx}px)` : undefined,
        }}
      />
      <div className="absolute inset-0 bg-black" style={{ opacity: settings.overlayOpacity }} />
    </div>
  );
}
