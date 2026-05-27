"use client";

import { useCallback, useEffect, useState } from "react";
import { ChatPanel } from "./chat-panel";
import { Preview } from "./preview";
import { CodeEditor } from "./code-editor";
import { EditorToolbar } from "./editor-toolbar";

interface Props {
  siteId: string;
  siteName: string;
  initialHtml: string;
  initialCss: string;
  initialJs: string;
}

export interface SiteContent {
  html: string;
  css: string;
  js: string;
}

export function Editor({ siteId, siteName, initialHtml, initialCss, initialJs }: Props) {
  const [content, setContent] = useState<SiteContent>({
    html: initialHtml,
    css: initialCss,
    js: initialJs,
  });
  const [busy, setBusy] = useState(false);
  const [activeTab, setActiveTab] = useState<"html" | "css" | "js">("html");

  // Listen for `Cmd/Ctrl + S` to no-op (avoid browser save prompt)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const updateContent = useCallback((patch: Partial<SiteContent>) => {
    setContent((c) => ({ ...c, ...patch }));
  }, []);

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-3.5rem)]">
      <EditorToolbar siteId={siteId} siteName={siteName} content={content} busy={busy} />
      <div className="flex-1 grid grid-cols-[340px_1fr_420px] min-h-0">
        <ChatPanel
          siteId={siteId}
          content={content}
          onGenerated={updateContent}
          busy={busy}
          setBusy={setBusy}
        />
        <Preview content={content} />
        <CodeEditor
          content={content}
          onChange={updateContent}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          readOnly={busy}
        />
      </div>
    </div>
  );
}
