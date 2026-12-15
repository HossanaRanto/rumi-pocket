"use client";

import { FluentProvider, SSRProvider, Toaster } from "@fluentui/react-components";
import { StyleRegistry } from "@/components/StyleRegistry";
import { rumiTheme } from "@/lib/theme";

export const TOASTER_ID = "app-toaster";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <StyleRegistry>
      <SSRProvider>
        {/* Keep layout styles off FluentProvider: Fluent copies its className onto portal mount nodes. */}
        <FluentProvider theme={rumiTheme}>
          <div className="app-root">{children}</div>
          <Toaster toasterId={TOASTER_ID} position="bottom-end" pauseOnHover />
        </FluentProvider>
      </SSRProvider>
    </StyleRegistry>
  );
}
