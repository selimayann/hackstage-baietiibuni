// Owner: Petru. Task: docs/team/petru.md, „WAVEZ” P1.5–P1.7. Contract: docs/API_CONTRACT.md, „AI și studioul artistului”.
// Studioul artistului (rol `artist`): comunitatea în cifre, harta orașelor care îl cer, recomandările AI, mesajul tradus.
import { lazy, Suspense, useEffect, useState } from "react";
import {
  ApiError,
  getStudioInsights,
  getStudioOverview,
} from "../../api/client";
import type { StudioInsight, StudioOverview } from "../../api/types";
import { useAuth } from "../../state/AuthContext";
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  PageSpinner,
  Spinner,
} from "../../components/ui";
import BarList from "../../components/studio/BarList";
import BroadcastPanel from "../../components/studio/BroadcastPanel";
import DailySummary from "../../components/studio/DailySummary";
import InsightCard from "../../components/studio/InsightCard";
import PendingMerchCard from "../../components/studio/PendingMerchCard";

const DemandMap = lazy(() => import("../../components/studio/DemandMap"));

const LANG: Record<string, string> = {
  ro: "Română",
  en: "Engleză",
  de: "Germană",
  fr: "Franceză",
  it: "Italiană",
  es: "Spaniolă",
  hu: "Maghiară",
};
const pct = (v: number) => `${Math.round(v * 100)}%`;
const num = (v: number) => v.toLocaleString("ro-RO");

type State<T> =
  | { status: "loading" }
  | { status: "ready"; data: T }
  | { status: "error"; error: unknown };

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card padding="sm" className="flex flex-col gap-1 px-5">
      <span className="text-sm text-muted">{label}</span>
      <span className="font-display text-4xl text-ink tabular-nums">
        {value}
      </span>
    </Card>
  );
}

export default function Studio() {
  const { user, loading } = useAuth();
  const [overview, setOverview] = useState<State<StudioOverview>>({
    status: "loading",
  });
  const [insights, setInsights] = useState<State<StudioInsight[]>>({
    status: "loading",
  });
  const [attempt, setAttempt] = useState(0);

  const userId = user?.id;
  useEffect(() => {
    if (userId === undefined) return;
    let alive = true;
    setOverview({ status: "loading" });
    setInsights({ status: "loading" });
    // Întâi studioul; recomandările AI (care costă) doar dacă serverul ne-a lăsat să-l vedem.
    // Cu STUDIO_DEMO=1, serverul arată studioul demo și fanilor: decide el, nu rolul din pagină.
    getStudioOverview()
      .then((data) => {
        if (!alive) return;
        setOverview({ status: "ready", data });
        return getStudioInsights().then(
          (ins) => alive && setInsights({ status: "ready", data: ins }),
          (error) => alive && setInsights({ status: "error", error }),
        );
      })
      .catch((error) => alive && setOverview({ status: "error", error }));
    return () => {
      alive = false;
    };
  }, [userId, attempt]);

  if (loading) return <PageSpinner />;

  // Stările fără studio (fără cont, alt rol, eroare) au și ele titlul paginii, ascuns vizual (#85).
  const shell = (children: React.ReactNode, withTitle = true) => (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-10">
      {withTitle && <h1 className="sr-only">Studioul artistului</h1>}
      {children}
    </div>
  );

  if (!user)
    return shell(
      <EmptyState
        title="Studioul e pentru artiști"
        description="Intră în contul de artist ca să-ți vezi comunitatea și recomandările."
        action={<Button to="/autentificare">Intră în cont</Button>}
      />,
    );

  if (overview.status === "error") {
    const forbidden =
      overview.error instanceof ApiError && overview.error.status === 403;
    return shell(
      forbidden ? (
        <EmptyState
          title="Studioul e doar pentru conturile de artist"
          description="Contul tău e de fan sau de organizator."
        />
      ) : (
        <ErrorState
          error={overview.error}
          onRetry={() => setAttempt((a) => a + 1)}
        />
      ),
    );
  }
  if (overview.status === "loading")
    return <PageSpinner label="Se încarcă studioul" />;

  const o = overview.data;
  return shell(
    <>
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-4xl text-ink">
          Studioul tău
        </h1>
        <p className="text-muted">
          Cine sunt fanii tăi, ce îi aduce înapoi și unde te așteaptă.
        </p>
      </header>

      <DailySummary />

      <PendingMerchCard />

      <section aria-label="Pe scurt" className="grid gap-4 sm:grid-cols-3">
        <Stat label="Urmăritori" value={num(o.followers)} />
        <Stat label="Abonați" value={num(o.subscribers)} />
        <Stat
          label="Revin la încă un concert sau o lansare"
          value={pct(o.returning_rate)}
        />
      </section>

      <section aria-labelledby="insights-title" className="flex flex-col gap-4">
        <h2 id="insights-title" className="text-xl font-bold text-ink">
          Recomandări
        </h2>
        {insights.status === "loading" ? (
          <Spinner label="AI-ul citește cifrele…" />
        ) : insights.status === "error" ? (
          <ErrorState
            error={insights.error}
            onRetry={() => setAttempt((a) => a + 1)}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {insights.data.map((i) => (
              <InsightCard key={i.id} insight={i} />
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="demand-title" className="flex flex-col gap-4">
        <h2 id="demand-title" className="text-xl font-bold text-ink">
          Unde te cer fanii
        </h2>
        <div className="grid gap-4 md:grid-cols-[3fr_2fr]">
          <Suspense fallback={<div className="h-80 rounded-2xl bg-subtle" />}>
            <DemandMap cities={o.demand} />
          </Suspense>
          <Card>
            <BarList
              label="Voturi „Vreau concert aici”, pe oraș"
              rows={o.demand.map((c) => ({ label: c.city, value: c.votes }))}
            />
          </Card>
        </div>
      </section>

      <section aria-label="Comunitatea" className="grid gap-4 md:grid-cols-3">
        <Card className="flex flex-col gap-4">
          <h2 className="font-bold text-ink">Fani pe țări</h2>
          <BarList
            label="Fani pe țări"
            rows={o.fans_by_country.map((c) => ({
              label: c.country,
              value: c.fans,
            }))}
          />
        </Card>
        <Card className="flex flex-col gap-4">
          <h2 className="font-bold text-ink">Fani pe limbi</h2>
          <BarList
            label="Fani pe limbi"
            rows={o.fans_by_language.map((l) => ({
              label: LANG[l.language] ?? l.language,
              value: l.fans,
            }))}
          />
        </Card>
        <Card className="flex flex-col gap-4">
          <h2 className="font-bold text-ink">Ce îi aduce înapoi</h2>
          <BarList
            label="Ce îi aduce înapoi"
            format={pct}
            rows={o.return_reasons.map((r) => ({
              label: r.label,
              value: r.share,
            }))}
          />
        </Card>
      </section>

      <BroadcastPanel canSend={user.role === "artist"} />
    </>,
    false,
  );
}
