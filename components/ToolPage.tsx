import type { ReactNode } from "react";
import ToolIntro from "@/components/ToolIntro";
import { TOOLS_BY_ID, type ToolId } from "@/lib/tools-content";

/** Shared page frame: title, one-line description, instructions with tour, then the tool itself. */
export default function ToolPage({ id, children }: { id: ToolId; children: ReactNode }) {
  const tool = TOOLS_BY_ID[id];
  return (
    <>
      <header className="page-head">
        <h1>{tool.name}</h1>
        <p className="lede">{tool.summary}</p>
      </header>
      <ToolIntro id={id} />
      <div className="tool-area">{children}</div>
    </>
  );
}
