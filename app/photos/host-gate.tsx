"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { PhotoRequestError, photoRequest } from "./request";

export default function HostGate({ children }: { children: ReactNode }) {
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    photoRequest("session").then(
      () => { if (active) setAuthorized(true); },
      (error: unknown) => {
        if (!active) return;
        setAuthorized(false);
        if (!(error instanceof PhotoRequestError && error.status === 401)) {
          setError(error instanceof Error ? error.message : "Couldn’t check your session.");
        }
      },
    );
    return () => { active = false; };
  }, []);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await photoRequest("session", { role: "host", value: password });
      setPassword("");
      setAuthorized(true);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn’t sign in.");
    } finally {
      setBusy(false);
    }
  }

  if (authorized === null) return <p role="status">Checking host access…</p>;
  if (authorized) return children;
  return (
    <form className="photo-panel photo-form" onSubmit={signIn}>
      <label>
        Host password
        <input type="password" required autoComplete="current-password" maxLength={256} value={password}
          onChange={(event) => setPassword(event.target.value)} disabled={busy} />
      </label>
      <button className="photo-button" disabled={busy}>Sign in</button>
      {error && <p className="photo-error" role="alert">{error}</p>}
    </form>
  );
}
