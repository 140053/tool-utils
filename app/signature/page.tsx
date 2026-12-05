import type { Metadata } from "next";
import SignatureCreator from "@/components/SignatureCreator";
import ToolPage from "@/components/ToolPage";

export const metadata: Metadata = { title: "E-signature", description: "Draw or type a signature and save it as PNG or SVG." };

export default function Page() {
  return (
    <ToolPage id="signature">
      <SignatureCreator />
    </ToolPage>
  );
}
