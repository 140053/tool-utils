"use client";

import { EVENTS, Joyride, type Step } from "react-joyride";
import type { TourStepDef } from "@/lib/tools-content";

const SERIF = '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';

/**
 * Themed react-joyride tour. Mount it to start and unmount it (via onEnd) to finish,
 * so every start begins at the first step. Steps whose target is not on the page are skipped.
 */
export default function GuidedTour({ steps, onEnd }: { steps: TourStepDef[]; onEnd: () => void }) {
  const joyrideSteps: Step[] = steps.map((s) => ({
    target: s.target,
    title: s.title,
    content: s.body,
    placement: s.placement ?? "bottom",
  }));

  return (
    <Joyride
      run
      continuous
      steps={joyrideSteps}
      onEvent={(data) => {
        if (data.type === EVENTS.TOUR_END) onEnd();
      }}
      options={{
        primaryColor: "var(--accent)",
        textColor: "var(--text)",
        backgroundColor: "var(--panel)",
        arrowColor: "var(--panel)",
        overlayColor: "rgba(8, 18, 14, 0.58)",
        zIndex: 1000,
        width: 360,
        showProgress: true,
        skipBeacon: true,
        closeButtonAction: "skip",
        buttons: ["back", "skip", "primary"],
        targetWaitTimeout: 700,
        scrollOffset: 88,
        spotlightRadius: 8,
        spotlightPadding: 8,
      }}
      locale={{
        back: "Back",
        close: "Close",
        last: "Done",
        next: "Next",
        nextWithProgress: "Next ({current} of {total})",
        skip: "Skip tour",
      }}
      styles={{
        tooltip: { fontFamily: "inherit", borderRadius: 8, border: "1px solid var(--border)", boxShadow: "0 8px 28px rgba(0,0,0,.28)" },
        tooltipTitle: { fontFamily: SERIF, fontSize: 18, fontWeight: 600 },
        tooltipContent: { fontSize: 14.5, lineHeight: 1.5, padding: "10px 0" },
        buttonPrimary: { borderRadius: 6, color: "var(--accent-text)", fontSize: 14, fontWeight: 600, padding: "8px 14px" },
        buttonBack: { color: "var(--text)", fontSize: 14 },
        buttonSkip: { color: "var(--muted)", fontSize: 14 },
        buttonClose: { color: "var(--muted)" },
      }}
    />
  );
}
