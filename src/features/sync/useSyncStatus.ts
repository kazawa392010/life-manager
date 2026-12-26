import { useEffect, useState } from 'react';
import { getSyncStatus, subscribeSyncStatus, type SyncStatusSnapshot } from '../../lib/syncStatus';

export function useSyncStatus(): SyncStatusSnapshot {
  const [snapshot, setSnapshot] = useState<SyncStatusSnapshot>(getSyncStatus);
  useEffect(() => subscribeSyncStatus(setSnapshot), []);
  return snapshot;
}
