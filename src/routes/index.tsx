import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";

export const Route = createFileRoute("/")({ component: Home });

// Client-only (Web Audio, timers, viewport lock, inputs).
const InboxLost = lazy(() => import("../game/InboxLost"));

function Home() {
  return (
    <Suspense fallback={<Loading />}>
      <InboxLost />
    </Suspense>
  );
}

function Loading() {
  return (
    <div className="gm-root flex w-full items-center justify-center" style={{ background: "#0a0c0f" }}>
      <span className="gm-mono text-[12px]" style={{ color: "#8b949e" }}>
        bağlanıyor…
      </span>
    </div>
  );
}
