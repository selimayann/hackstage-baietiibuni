// Owner: Petru. Rezumatul zilei pentru artist (WAVEZ P3): generat o dată pe zi, vine și ca notificare.
import { Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { Card } from "../ui";

interface StudioSummary {
  title: string;
  text: string;
  date: string;
  ai: boolean;
}

// Fallback local până apare getStudioSummary în api/client.ts (Ayan): același cookie de sesiune.
async function getStudioSummary(): Promise<StudioSummary> {
  const res = await fetch("/api/studio/summary");
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
}

export default function DailySummary() {
  const [summary, setSummary] = useState<StudioSummary | null>(null);

  useEffect(() => {
    let alive = true;
    getStudioSummary()
      .then((s) => alive && setSummary(s))
      .catch(() => {}); // rezumatul e un plus: fără el, studioul merge la fel
    return () => {
      alive = false;
    };
  }, []);

  if (!summary) return null;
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
