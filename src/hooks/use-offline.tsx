/**
 * حالة الاتصال وقائمة المزامنة — واجهة React موحّدة لكل الشاشات.
 */
import { useCallback, useEffect, useState } from "react";
import {
  flushSyncQueue,
  getSyncLog,
  getSyncQueue,
  subscribeSync,
  type SyncOp,
} from "@/lib/offline/sync-queue";

export function useOnline(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

export interface OfflineState {
  online: boolean;
  queue: SyncOp[];
  log: SyncOp[];
  pending: number;
  sending: number;
  failed: number;
  flush: () => void;
}

export function useOfflineSync(): OfflineState {
  const online = useOnline();
  const [queue, setQueue] = useState<SyncOp[]>([]);
  const [log, setLog] = useState<SyncOp[]>([]);

  useEffect(() => {
    const read = () => {
      setQueue([...getSyncQueue()]);
      setLog([...getSyncLog()]);
    };
    read();
    return subscribeSync(read);
  }, []);

  const flush = useCallback(() => {
    void flushSyncQueue();
  }, []);

  return {
    online,
    queue,
    log,
    pending: queue.filter((o) => o.status === "pending").length,
    sending: queue.filter((o) => o.status === "sending").length,
    failed: queue.filter((o) => o.status === "failed").length,
    flush,
  };
}
