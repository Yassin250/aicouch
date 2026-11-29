"use client";

import { useEffect, useRef } from "react";

import { announceDataChanged } from "@/components/planner-auto-refresh";

/**
 * Honours `?start=<activityId>` on the planner.
 *
 * That URL is how a reminder's "Start studying" arrives here: the service
 * worker's notification action and the in-page banner both open it. It starts
 * the **existing** timer for that activity through the same endpoint the play
 * button uses, so there is one timer and one record of study time.
 *
 * It is deliberately forgiving:
 *  - the parameter is stripped from the address bar as soon as it is consumed,
 *    so a refresh, a poll or a second tab cannot start the session again;
 *  - a session whose timer is already running is left alone (the server treats
 *    start as idempotent), so arriving twice never resets elapsed time;
 *  - a failed start changes nothing and says nothing: the planner is already on
 *    screen with the session's own controls.
 */
export function PlannerStartAction() {
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current) return;
    handled.current = true;

    const url = new URL(window.location.href);
    const activityId = url.searchParams.get("start");
    if (!activityId) return;

    // Consume the parameter before doing any work, so no later render, refresh
    // or poll can act on it a second time.
    url.searchParams.delete("start");
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );

    void (async () => {
      try {
        const response = await fetch(
          `/api/activities/${encodeURIComponent(activityId)}/start`,
          { method: "POST" },
        );
        if (!response.ok) return;

        const json = (await response.json()) as { started?: boolean };
        // Nothing changed when the run was already going; the screen does not
        // need a refresh for that.
        if (json.started) announceDataChanged();
      } catch {
        // The session's own start button is still there to try again.
      }
    })();
  }, []);

  return null;
}
