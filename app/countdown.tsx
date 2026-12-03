"use client";

import { useEffect, useState } from "react";

export default function Countdown({ startsAt }: { startsAt: string }) {
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    const deadline = Date.parse(startsAt);

    function tick() {
      const milliseconds = deadline - Date.now();
      setRemaining(Math.max(0, Math.ceil(milliseconds / 1000)));
      if (milliseconds > 0) {
        timeout = window.setTimeout(tick, milliseconds % 1000 || 1000);
      }
    }

    let timeout = window.setTimeout(tick, 0);
    return () => window.clearTimeout(timeout);
  }, [startsAt]);

  const units = [
    { label: "Days", value: Math.floor((remaining ?? 0) / 86400) },
    { label: "Hours", value: Math.floor(((remaining ?? 0) % 86400) / 3600) },
    { label: "Minutes", value: Math.floor(((remaining ?? 0) % 3600) / 60) },
    { label: "Seconds", value: (remaining ?? 0) % 60 },
  ];

  return (
    <div className="countdown" role="timer" aria-labelledby="countdown-label">
      <p className="label" id="countdown-label">
        {remaining === 0 ? "Party time!" : "Until the party"}
      </p>
      <dl className="countdown-units" aria-hidden={remaining === null}>
        {units.map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{remaining === null ? "–" : String(value).padStart(2, "0")}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
