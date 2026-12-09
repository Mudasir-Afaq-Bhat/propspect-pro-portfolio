import { get, set, del, keys } from "idb-keyval";
import { supabase } from "@/integrations/supabase/client";
import { createOfflineStore } from "./offlineDb";

const reportStore = createOfflineStore("reports");

export interface OfflineReportSnapshot {
  reportId: string;
  cachedAt: number;
  report: any;
  sections: any[];
  checklist: any | null;
  conditionSummary: any | null;
}

export async function saveReportOffline(reportId: string): Promise<OfflineReportSnapshot> {
  const { data: report, error: rErr } = await supabase
    .from("reports")
    .select(`*, property:properties(*), template:templates(name, json_schema)`)
    .eq("id", reportId)
    .single();
  if (rErr) throw rErr;

  const { data: sections, error: sErr } = await supabase
    .from("report_sections")
    .select(`*, items:report_items(*)`)
    .eq("report_id", reportId)
    .order("section_order");
  if (sErr) throw sErr;

  const { data: checklist } = await supabase
    .from("report_checklists")
    .select("*")
    .eq("report_id", reportId)
    .maybeSingle();

  const { data: conditionSummary } = await supabase
    .from("condition_summaries")
    .select("*")
    .eq("report_id", reportId)
    .maybeSingle();

  const snapshot: OfflineReportSnapshot = {
    reportId,
    cachedAt: Date.now(),
    report,
    sections: sections || [],
    checklist,
    conditionSummary,
  };

  await set(`report:${reportId}`, snapshot, reportStore);
  return snapshot;
}

export async function loadReportOffline(reportId: string): Promise<OfflineReportSnapshot | null> {
  return (await get(`report:${reportId}`, reportStore)) || null;
}

export async function removeReportOffline(reportId: string): Promise<void> {
  await del(`report:${reportId}`, reportStore);
}

export async function listCachedReports(): Promise<string[]> {
  const k = await keys(reportStore);
  return k
    .filter((x): x is string => typeof x === "string" && x.startsWith("report:"))
    .map((x) => x.slice("report:".length));
}
