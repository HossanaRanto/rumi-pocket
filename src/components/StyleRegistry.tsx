"use client";

import { createDOMRenderer, RendererProvider, renderToStyleElements } from "@fluentui/react-components";
import { useServerInsertedHTML } from "next/navigation";
import { useRef, useState } from "react";

/**
 * Pages are streamed: first the frame with the loading skeleton, then the content. Styles for the content are only
 * known once it has rendered, so each part must carry its own new styles. They're written just before that part, so the
 * skeleton stays until the content can appear fully styled.
 *
 * Later parts arrive inside <body>, after the styles in <head>. Griffel depends on the order of its style tags
 * (base rules, then hover, then @media…), so this script moves them to their place in <head> right away, before the
 * content is shown. It sorts the same way Griffel does: bucket, then media or container query, then priority.
 */
const PLACE_STREAMED_STYLES = `(function(){
var B="rdlvwfihasktmcx",A="data-make-styles-bucket";
function k(e){var b=e.getAttribute(A);return[B.indexOf(b),b==="m"?e.media||"":b==="x"?e.getAttribute("data-container")||"":"",Number(e.getAttribute("data-priority"))||0]}
function c(a,b){for(var i=0;i<3;i++){if(a[i]<b[i])return -1;if(a[i]>b[i])return 1}return 0}
document.querySelectorAll("body style["+A+"]").forEach(function(s){
var h=document.head.querySelectorAll("style["+A+"]"),n=k(s),i=h.length-1;
while(i>=0&&c(n,k(h[i]))<0)i--;
if(i>=0)h[i].after(s);else if(h.length)h[0].before(s);else document.head.appendChild(s);
});
var t=document.currentScript;if(t)t.remove();
})()`;

export function StyleRegistry({ children }: { children: React.ReactNode }) {
  const [renderer] = useState(() => createDOMRenderer());
  // How many rules of each stylesheet were already sent.
  const sent = useRef<Record<string, number>>({});
  const firstPart = useRef(true);

  useServerInsertedHTML(() => {
    const fresh: typeof renderer.stylesheets = {};
    for (const [key, sheet] of Object.entries(renderer.stylesheets)) {
      if (!sheet) continue;
      const rules = sheet.cssRules();
      const from = sent.current[key] ?? 0;
      if (rules.length === from) continue;
      sent.current[key] = rules.length;
      const added = rules.slice(from);
      fresh[key] = { ...sheet, cssRules: () => added };
    }
    const styles = renderToStyleElements({ ...renderer, stylesheets: fresh });
    if (!styles.length) return null;
    const isFirst = firstPart.current;
    firstPart.current = false;
    return (
      <>
        {styles}
        {!isFirst && <script dangerouslySetInnerHTML={{ __html: PLACE_STREAMED_STYLES }} />}
      </>
    );
  });

  return <RendererProvider renderer={renderer}>{children}</RendererProvider>;
}
