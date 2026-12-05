import Link from "next/link";
import LandingActions from "@/components/LandingActions";
import { GROUPS } from "@/lib/tools-content";

export default function Home() {
  return (
    <>
      <header className="page-head">
        <h1>Tool Utils</h1>
        <p className="lede">
          Browser tools for library work and thesis research. Files and numbers are processed on this device and are not uploaded.
        </p>
        <LandingActions />
      </header>

      <div className="home-grid">
        <div data-tour="tool-list">
          {GROUPS.map((g) => (
            <section key={g.id} className="tool-group" id={g.id}>
              <h2>{g.title}</h2>
              <ul className="tool-rows">
                {g.tools.map((t) => (
                  <li key={t.id}>
                    <Link className="tool-row" href={t.path}>
                      <span className="tool-name">{t.name}</span>
                      <span className="tool-sum">{t.summary}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        <aside className="panel howto" aria-label="How to use this app">
          <h2>How to use this app</h2>
          <ol>
            <li>Open a tool from the sidebar or from the list.</li>
            <li>Read the instructions at the top of the tool. They open on your first visit and stay available under Show instructions.</li>
            <li>Select Start guided tour for a walk through that tool's screen, one area at a time.</li>
            <li>In the research tools, open Computation under the results to see the working with your numbers and download it as a PDF.</li>
          </ol>
        </aside>
      </div>
    </>
  );
}
