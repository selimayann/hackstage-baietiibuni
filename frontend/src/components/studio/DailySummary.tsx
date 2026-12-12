// Owner: Petru. Rezumatul zilei pentru artist (WAVEZ P3): generat o dată pe zi, vine și ca notificare.
import { Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { getStudioSummary } from "../../api/client";
import type { StudioSummary } from "../../api/types";
import { Card } from "../ui";

export default function DailySummary() {
  const [summary, setSummary] = useState<StudioSummary | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    getStudioSummary()
      .then((s) => alive && setSummary(s))
      .catch(() => alive && setFailed(true)); // rezumatul e un plus: fără el, studioul merge la fel
    return () => {
      alive = false;
    };
  }, []);

  if (failed) return null;
  // cât se scrie rezumatul, cardul își ține deja locul: pagina nu sare când apare
  if (!summary)
    return (
      <Card as="section" aria-busy="true" aria-label="Se scrie rezumatul zilei" className="flex gap-4">
        <Sun aria-hidden="true" className="size-6 shrink-0 text-muted" />
        <div className="flex flex-1 animate-pulse flex-col gap-2 motion-reduce:animate-none">
          <div className="h-3 w-28 rounded bg-subtle" />
          <div className="h-5 w-3/4 rounded bg-subtle" />
          <div className="h-4 w-full rounded bg-subtle" />
          <div className="h-4 w-2/3 rounded bg-subtle" />
        </div>
      </Card>
    );
  return (
    <Card as="section" aria-labelledby="summary-title" className="flex gap-4">
      <Sun aria-hidden="true" className="size-6 shrink-0 text-primary" />
      <div className="flex flex-col gap-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">
          Rezumatul zilei
        </p>
        <h2 id="summary-title" className="text-lg font-bold text-ink">
          {summary.title}
        </h2>
        <p className="text-sm text-ink">{summary.text}</p>
      </div>
    </Card>
  );
}
