// Owner: Petru. Mesajul artistului: îl scrie o dată, fiecare fan îl primește tradus în limba lui.
import { useEffect, useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import { ApiError, getBroadcasts, sendBroadcast } from "../../api/client";
import type { Broadcast } from "../../api/types";
import { Button, Card } from "../ui";

const LANG: Record<string, string> = {
  original: "Ce ai scris",
  ro: "Română",
  en: "Engleză",
  de: "Germană",
  fr: "Franceză",
  it: "Italiană",
  es: "Spaniolă",
  hu: "Maghiară",
  bg: "Bulgară",
  uk: "Ucraineană",
  ru: "Rusă",
  pl: "Poloneză",
  tr: "Turcă",
};

/** `canSend`: doar contul cu rolul `artist` trimite; ceilalți (modul demo) văd doar mesajele trimise. */
export default function BroadcastPanel({ canSend }: { canSend: boolean }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<Broadcast[]>([]);

  useEffect(() => {
    getBroadcasts()
      .then(setSent)
      .catch(() => {});
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      const b = await sendBroadcast(text.trim());
      setSent((list) => [b, ...list]);
      setText("");
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Serverul nu răspunde. Mai încearcă.",
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <Card
      as="section"
      aria-labelledby="broadcast-title"
      className="flex flex-col gap-5"
    >
      <div className="flex flex-col gap-1">
        <h2 id="broadcast-title" className="text-xl font-bold text-ink">
          Scrie-le fanilor
        </h2>
        <p className="text-sm text-muted">
          Scrii o dată, în română. Fiecare fan primește notificarea tradusă în
          limba lui.
        </p>
      </div>

      {!canSend ? (
        <p className="rounded-2xl bg-subtle p-3 text-sm text-muted">
          Doar contul de artist poate trimite mesaje. Aici vezi studioul
          artistului demo.
        </p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <label htmlFor="broadcast-text" className="sr-only">
            Mesajul către fani
          </label>
          <textarea
            id="broadcast-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1000}
            rows={3}
            placeholder="De exemplu: Vin la Cluj în martie, iar abonații primesc biletele primii!"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "broadcast-error" : undefined}
            className="w-full rounded-2xl bg-surface p-3 text-ink ring-1 ring-line-strong ring-inset placeholder:text-muted focus:ring-2 focus:ring-primary focus:outline-none"
          />
          {error && (
            <p id="broadcast-error" className="text-sm text-danger">
              {error}
            </p>
          )}
          <Button
            type="submit"
            loading={sending}
            disabled={!text.trim()}
            icon={<Send aria-hidden="true" className="size-4" />}
            className="self-start"
          >
            {sending ? "Se traduce și se trimite…" : "Trimite"}
          </Button>
        </form>
      )}

      <div aria-live="polite" className="flex flex-col gap-4">
        {sent.map((b) => (
          <article
            key={b.id}
            className="flex flex-col gap-3 rounded-2xl bg-subtle p-4"
          >
            <p className="text-xs text-muted">
              {new Date(b.sent_at).toLocaleString("ro-RO", {
                dateStyle: "medium",
                timeStyle: "short",
              })}{" "}
              · {b.recipients === 1 ? "1 fan" : `${b.recipients} fani`}
            </p>
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              {/* originalul, scris de artist, mereu primul; apoi traducerile în alte limbi */}
              {[
                ["original", b.text] as const,
                ...Object.entries(b.translations).filter(([, t]) => t !== b.text),
              ].map(([lang, t]) => (
                <div key={lang} className="flex flex-col gap-0.5">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">
                    {LANG[lang] ?? lang}
                  </dt>
                  <dd className="whitespace-pre-line text-ink">{t}</dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
      </div>
    </Card>
  );
}
