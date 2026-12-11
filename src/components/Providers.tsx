"use client";

import {
  createDOMRenderer,
  FluentProvider,
  RendererProvider,
  renderToStyleElements,
  SSRProvider,
  Toaster,
} from "@fluentui/react-components";
import { useServerInsertedHTML } from "next/navigation";
import { useRef, useState } from "react";
import { rumiTheme } from "@/lib/theme";

export const TOASTER_ID = "app-toaster";

export function Providers({ children }: { children: React.ReactNode }) {
  const [renderer] = useState(() => createDOMRenderer());
  const didRender = useRef(false);

  useServerInsertedHTML(() => {
    if (didRender.current) return null;
    didRender.current = true;
    return <>{renderToStyleElements(renderer)}</>;
  });

  return (
    <RendererProvider renderer={renderer}>
      <SSRProvider>
        {/* Keep layout styles off FluentProvider: Fluent copies its className onto portal mount nodes. */}
        <FluentProvider theme={rumiTheme}>
          <div className="app-root">{children}</div>
          <Toaster toasterId={TOASTER_ID} position="bottom-end" pauseOnHover />
        </FluentProvider>
      </SSRProvider>
    </RendererProvider>
  );
}
