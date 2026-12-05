import type { Metadata } from "next";
import OrganizePdf from "@/components/OrganizePdf";
import ToolPage from "@/components/ToolPage";

export const metadata: Metadata = { title: "Organize PDF", description: "Reorder, rotate, duplicate, delete and add pages in a PDF." };

export default function Page() {
  return (
    <ToolPage id="pdf">
      <OrganizePdf />
    </ToolPage>
  );
}
