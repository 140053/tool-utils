import type { Metadata } from "next";
import BarcodeGenerator from "@/components/BarcodeGenerator";
import ToolPage from "@/components/ToolPage";

export const metadata: Metadata = { title: "Barcode", description: "Create barcodes in ten formats and save them as PNG or SVG." };

export default function Page() {
  return (
    <ToolPage id="barcode">
      <BarcodeGenerator />
    </ToolPage>
  );
}
