"use client";

import { useMemo } from "react";
import type { SiteContent } from "./editor";

// Build a self-contained HTML doc from html + css + js fragments.
// Always wraps in our security harness: sandbox without same-origin + tight CSP.
function buildSrcDoc({ html, css, js }: SiteContent): string {
  // If the user already provided a full <!doctype>, inject css/js into it.
  // Otherwise wrap a minimal doc around the fragment.
  const hasDoctype = /^\s*<!doctype/i.test(html);
  const extraHead = (css ? `<style>${css}</style>` : "") +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'self' 'unsafe-inline' https: data: blob:; script-src 'self' 'unsafe-inline' https://cdn.tailwindcss.com https://cdn.jsdelivr.net https://unpkg.com https://esm.sh; connect-src 'self' https:; img-src 'self' https: data: blob:; font-src 'self' https: data:;">`;
  const extraBody = js ? `<script>${js}<\/script>` : "";

  if (hasDoctype) {
    let out = html;
    if (extraHead) out = out.replace(/<\/head>/i, `${extraHead}</head>`);
    if (extraBody) out = out.replace(/<\/body>/i, `${extraBody}</body>`);
    return out;
  }
  return `<!doctype html><html><head><meta charset="utf-8">${extraHead}</head><body>${html}${extraBody}</body></html>`;
}

interface Props {
  content: SiteContent;
}

export function Preview({ content }: Props) {
  const srcDoc = useMemo(() => buildSrcDoc(content), [content]);
  const empty = !content.html.trim();

  return (
    <div className="flex-1 bg-muted/30 flex flex-col min-h-0 border-r">
      {empty ? (
        <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
          Use the chat on the left to generate a landing page.
        </div>
      ) : (
        <iframe
          title="preview"
          className="flex-1 w-full bg-white"
          // CRITICAL: NO `allow-same-origin`. Generated JS cannot read parent cookies/localStorage.
          sandbox="allow-scripts allow-forms allow-popups allow-modals"
          srcDoc={srcDoc}
        />
      )}
    </div>
  );
}
