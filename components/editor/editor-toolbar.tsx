"use client";

import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import type { SiteContent } from "./editor";

interface Props {
  siteId: string;
  siteName: string;
  content: SiteContent;
  busy: boolean;
}

export function EditorToolbar({ siteId, siteName, busy }: Props) {
  async function exportZip() {
    if (busy) return;
    try {
      const res = await fetch(`/api/sites/${siteId}/export`);
      if (!res.ok) {
        const msg = await res.text();
        throw new Error(msg || "Export failed");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${siteName.toLowerCase().replace(/\s+/g, "-")}.zip`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Exported!");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="h-12 border-b flex items-center justify-between px-4 gap-3">
      <div className="text-sm font-medium truncate">{siteName}</div>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" onClick={exportZip} disabled={busy}>
          Export ZIP
        </Button>
      </div>
    </div>
  );
}
