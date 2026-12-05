"use client";

import { useEffect, useState } from "react";
import GuidedTour from "@/components/GuidedTour";
import { TOOLS_BY_ID, type ToolId } from "@/lib/tools-content";

/** What the tool is for, numbered instructions, limits, and the guided-tour button. Open on a first visit. */
export default function ToolIntro({ id }: { id: ToolId }) {
  const tool = TOOLS_BY_ID[id];
  const [open, setOpen] = useState(false);
  const [touring, setTouring] = useState(false);

  // First visit to this tool: show the instructions once, then keep them one click away.
  useEffect(() => {
    try {
      const key = `tool-utils:intro:${id}`;
      if (!window.localStorage.getItem(key)) {
        window.localStorage.setItem(key, "1");
        setOpen(true);
      }
    } catch {
      /* storage blocked: the instructions stay closed until the button is used */
    }
  }, [id]);

  const panelId = `intro-${id}`;
  return (
    <section className="intro" aria-label={`${tool.name} instructions`}>
      <div className="intro-bar">
        <p className="intro-title">Instructions and guided tour</p>
        <div className="actions">
          <button className="ghost" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
            {open ? "Hide instructions" : "Show instructions"}
          </button>
          <button onClick={() => setTouring(true)}>Start guided tour</button>
        </div>
      </div>
      {open && (
        <div className="intro-body" id={panelId}>
          <div className="intro-steps">
            <h2>How to use it</h2>
            <ol>{tool.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          </div>
          <div className="intro-about">
            <h2>What it is for</h2>
            <p>{tool.about}</p>
            <h2>Good to know</h2>
            <ul>{tool.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
          </div>
        </div>
      )}
      {touring && <GuidedTour steps={tool.tour} onEnd={() => setTouring(false)} />}
    </section>
  );
}
