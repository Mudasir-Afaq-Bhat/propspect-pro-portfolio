import { useEffect, useState } from "react";
import { reachability } from "@/utils/reachability";

export function useReachable(): boolean {
  const [r, setR] = useState(reachability.isReachable());
  useEffect(() => {
    const unsub = reachability.subscribe(setR);
    return () => { unsub(); };
  }, []);
  return r;
}
