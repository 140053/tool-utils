import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ResearchTool from "@/components/ResearchTools";
import ToolPage from "@/components/ToolPage";
import { RESEARCH_IDS, TOOLS_BY_ID, type ResearchId } from "@/lib/tools-content";

export const dynamicParams = false;

export function generateStaticParams() {
  return RESEARCH_IDS.map((tool) => ({ tool }));
}

const isResearchId = (v: string): v is ResearchId => (RESEARCH_IDS as string[]).includes(v);

export async function generateMetadata({ params }: { params: Promise<{ tool: string }> }): Promise<Metadata> {
  const { tool } = await params;
  if (!isResearchId(tool)) return {};
  return { title: TOOLS_BY_ID[tool].name, description: TOOLS_BY_ID[tool].summary };
}

export default async function Page({ params }: { params: Promise<{ tool: string }> }) {
  const { tool } = await params;
  if (!isResearchId(tool)) notFound();
  return (
    <ToolPage id={tool}>
      <ResearchTool id={tool} />
    </ToolPage>
  );
}
