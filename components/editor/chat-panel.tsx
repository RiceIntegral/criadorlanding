"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { SiteContent } from "./editor";

interface Message {
  role: "user" | "assistant";
  content: string;
  meta?: string;
}

interface Props {
  siteId: string;
  content: SiteContent;
  onGenerated: (patch: Partial<SiteContent>) => void;
  busy: boolean;
  setBusy: (b: boolean) => void;
}

export function ChatPanel({ siteId, content, onGenerated, busy, setBusy }: Props) {
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);

  async function submit() {
    if (!prompt.trim() || busy) return;
    const userMsg: Message = { role: "user", content: prompt };
    setMessages((m) => [...m, userMsg]);
    setBusy(true);
    const sent = prompt;
    setPrompt("");

    try {
      const res = await fetch("/api/sites/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ siteId, prompt: sent }),
      });
      if (!res.ok) {
        const txt = await res.text();
        if (res.status === 429) throw new Error("Rate limit — wait a moment and try again.");
        if (res.status === 403) throw new Error("Daily quota reached or account blocked.");
        throw new Error(txt || `HTTP ${res.status}`);
      }
      const data = await res.json();
      onGenerated({ html: data.html, css: data.css, js: data.js });
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          content: data.summary || "Done.",
          meta: `${data.latencyMs}ms · in:${data.usage.input} out:${data.usage.output} cache:${data.usage.cacheRead}`,
        },
      ]);
      if (data.flagged?.length) {
        toast.warning(`Sanitizer stripped ${data.flagged.length} unsafe pattern(s).`);
      }
    } catch (e) {
      toast.error((e as Error).message);
      setMessages((m) => [...m, { role: "assistant", content: `Error: ${(e as Error).message}` }]);
    } finally {
      setBusy(false);
    }
  }

  const isFirstGen = !content.html.trim();

  return (
    <div className="flex flex-col min-h-0 border-r">
      <div className="h-10 border-b flex items-center px-3 text-sm font-medium">Chat</div>
      <ScrollArea className="flex-1 min-h-0">
        <div className="p-3 space-y-3">
          {messages.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {isFirstGen
                ? "Describe your landing page. E.g.: A landing page for an AI proofreading tool aimed at writers, dark theme, minimalist."
                : "Ask for changes. E.g.: change the headline to ...; swap the color palette to ...; add a pricing section."}
            </p>
          )}
          {messages.map((m, i) => (
            <div
              key={i}
              className={`text-sm rounded-md p-2.5 ${
                m.role === "user" ? "bg-accent" : "bg-muted"
              }`}
            >
              <div className="text-xs uppercase tracking-wide text-muted-foreground mb-1">
                {m.role}
              </div>
              <div className="whitespace-pre-wrap break-words">{m.content}</div>
              {m.meta && <div className="text-xs text-muted-foreground mt-1">{m.meta}</div>}
            </div>
          ))}
          {busy && (
            <div className="text-sm text-muted-foreground animate-pulse">Claude is working…</div>
          )}
        </div>
      </ScrollArea>
      <div className="border-t p-3 space-y-2">
        <Textarea
          rows={3}
          placeholder="Describe what you want…"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") submit();
          }}
          disabled={busy}
        />
        <div className="flex justify-between items-center">
          <span className="text-xs text-muted-foreground">⌘/Ctrl + Enter to send</span>
          <Button size="sm" onClick={submit} disabled={!prompt.trim() || busy}>
            {busy ? "..." : isFirstGen ? "Generate" : "Edit"}
          </Button>
        </div>
      </div>
    </div>
  );
}
