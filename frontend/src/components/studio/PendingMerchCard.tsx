// Owner: Petru. Issue #274: artistul află din studio că are modele de merch de la fani care îl așteaptă.
// Date: getPendingMerch() (src/api/merch.ts). Fără modele în așteptare (sau la eroare), cardul nu apare.
import { Shirt } from "lucide-react";
import { useEffect, useState } from "react";
import { getPendingMerch } from "../../api/merch";
import { Button, Card } from "../ui";

export default function PendingMerchCard() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let alive = true;
    getPendingMerch().then(
      (list) => alive && setCount(list.length),
      () => alive && setCount(0),
    );
    return () => {
      alive = false;
    };
  }, []);

  if (count === 0) return null;
  return (
    <Card
      padding="sm"
      className="flex flex-wrap items-center justify-between gap-4 px-5"
    >
      <div className="flex items-center gap-3">
        <Shirt aria-hidden className="size-6 text-accent" />
        <div className="flex flex-col">
          <h2 className="font-bold text-ink">Merch de la fani</h2>
          <p className="text-sm text-muted">
            {count === 1
              ? "Un model te așteaptă să-l aprobi."
              : `${count} modele te așteaptă să le aprobi.`}{" "}
            Ajung în galerie doar după aprobarea ta.
          </p>
        </div>
      </div>
      <Button to="/merch#de-aprobat">Vezi și aprobă</Button>
    </Card>
  );
}
