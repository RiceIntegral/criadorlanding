"use client";

import dynamic from "next/dynamic";
import { useCallback } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { SiteContent } from "./editor";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="flex-1 flex items-center justify-center text-sm text-muted-foreground">
      Loading editor…
    </div>
  ),
});

interface Props {
  content: SiteContent;
  onChange: (patch: Partial<SiteContent>) => void;
  activeTab: "html" | "css" | "js";
  setActiveTab: (t: "html" | "css" | "js") => void;
  readOnly: boolean;
}

export function CodeEditor({ content, onChange, activeTab, setActiveTab, readOnly }: Props) {
  const value = content[activeTab];
  const language = activeTab === "js" ? "javascript" : activeTab;

  const handleChange = useCallback(
    (v: string | undefined) => {
      if (v == null) return;
      onChange({ [activeTab]: v });
    },
    [activeTab, onChange]
  );

  return (
    <div className="flex flex-col min-h-0">
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "html" | "css" | "js")}>
        <TabsList className="rounded-none w-full justify-start border-b h-10">
          <TabsTrigger value="html">HTML</TabsTrigger>
          <TabsTrigger value="css">CSS</TabsTrigger>
          <TabsTrigger value="js">JS</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="flex-1 min-h-0">
        <MonacoEditor
          height="100%"
          language={language}
          theme="vs-dark"
          value={value}
          onChange={handleChange}
          options={{
            readOnly,
            minimap: { enabled: false },
            fontSize: 13,
            wordWrap: "on",
            scrollBeyondLastLine: false,
            automaticLayout: true,
          }}
        />
      </div>
    </div>
  );
}
