import { useEffect, useState } from "react";
import { CloudOff, Loader2, AlertCircle, CheckCircle2 } from "lucide-react";
import { captureUploadQueue, type QueueItem } from "@/utils/captureUploadQueue";
import { useReachable } from "@/hooks/useReachable";

export function OfflineIndicator() {
  const online = useReachable();
  const [items, setItems] = useState<QueueItem[]>([]);
  const [justFinished, setJustFinished] = useState(false);

  useEffect(() => {
    const unsub = captureUploadQueue.subscribe((all) => setItems(all));
    return () => { unsub(); };
  }, []);

  const pending = items.filter((i) => i.status === "pending" || i.status === "uploading").length;
  const failed = items.filter((i) => i.status === "error").length;

  // Show a transient "all uploaded" confirmation when the queue drains
  useEffect(() => {
    if (pending === 0 && failed === 0 && items.length > 0 && online) {
      setJustFinished(true);
      const t = setTimeout(() => setJustFinished(false), 4000);
      return () => clearTimeout(t);
    }
  }, [pending, failed, items.length, online]);

  // Warn the user before they accidentally close the tab with pending uploads
  useEffect(() => {
    if (pending === 0) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
      return "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [pending]);

  if (online && pending === 0 && failed === 0 && !justFinished) return null;

  return (
    <div className="flex items-center gap-2 text-xs">
      {!online && (
        <span className="flex items-center gap-1 px-2 py-1 rounded-md bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-200 font-medium">
          <CloudOff className="h-3.5 w-3.5" />
          Offline — captures are saved
        </span>
      )}
      {pending > 0 && (
        <span className="flex items-center gap-1 px-2 py-1 rounded-md bg-muted text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          {online ? `Syncing ${pending}` : `${pending} queued`}
        </span>
      )}
      {failed > 0 && (
        <span className="flex items-center gap-1 px-2 py-1 rounded-md bg-destructive/10 text-destructive">
          <AlertCircle className="h-3.5 w-3.5" />
          {failed} failed
        </span>
      )}
      {justFinished && (
        <span className="flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-100 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-200 font-medium">
          <CheckCircle2 className="h-3.5 w-3.5" />
          All uploaded — safe to close
        </span>
      )}
    </div>
  );
}
