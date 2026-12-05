"use client";

import { useState } from "react";
import GuidedTour from "@/components/GuidedTour";
import { WELCOME_TOUR } from "@/lib/tools-content";

/** Starts the app-level tour. On narrow screens the sidebar is hidden, so steps that point at it are left out. */
export default function LandingActions() {
  const [steps, setSteps] = useState<typeof WELCOME_TOUR | null>(null);

  const start = () => {
    const narrow = window.matchMedia("(max-width: 900px)").matches;
    setSteps(narrow ? WELCOME_TOUR.filter((s) => !s.target.includes("nav-")) : WELCOME_TOUR);
  };

  return (
    <>
      <div className="actions" style={{ marginTop: 18 }}>
        <button onClick={start}>Take the one-minute tour</button>
      </div>
      {steps && <GuidedTour steps={steps} onEnd={() => setSteps(null)} />}
    </>
  );
}
