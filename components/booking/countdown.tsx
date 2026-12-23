import { useEffect, useRef, useState } from "react";
import { mmss } from "@/lib/format";

/** A 15-minute hold on the picked tables. */
export interface Hold {
  reference: string;
  stallCodes: string[];
  expiresAt: number;
}

/** Ticks every second; fires `onExpire` once when the hold runs out. */
export function Countdown({
  expiresAt,
  onExpire,
}: {
  expiresAt: number;
  onExpire: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  const fired = useRef(false);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.round((expiresAt - now) / 1000));
  useEffect(() => {
    if (left <= 0 && !fired.current) {
      fired.current = true;
      onExpire();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left]);
  if (left <= 0) return null;
  return (
    <p className="text-xs font-semibold text-red-600">
      Tables held — {mmss(left)} left
    </p>
  );
}
