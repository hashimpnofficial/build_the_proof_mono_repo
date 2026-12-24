"use client";
import { useEffect, useRef, useState } from "react";
import { LostPage } from "./lost-page";

/** Slow enough to stay well under the server's limit of 10 session checks a minute. */
const WAIT = 20;

/** Shown when the session could not be checked (too many page loads in a minute, or no connection). Tries again by itself. */
export function SessionLost({ onRetry }: { onRetry: () => void }) {
  const [left, setLeft] = useState(WAIT), retry = useRef(onRetry);
  useEffect(() => { retry.current = onRetry; }, [onRetry]);
  useEffect(() => {
    // A tab in the background keeps waiting: it has nobody to show the page to.
    const timer = window.setInterval(() => { if (!document.hidden) setLeft(n => Math.max(0, n - 1)); }, 1000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => { if (left === 0) retry.current(); }, [left]);
  return (
    <LostPage kind="broken" title="We couldn’t open your account just now" text="This can happen when many pages are opened at once, or the connection drops. It usually clears within a minute.">
      <button type="button" className="btn" onClick={onRetry}>Try now</button>
      <span>Trying again in {left} {left === 1 ? "second" : "seconds"}</span>
    </LostPage>
  );
}
