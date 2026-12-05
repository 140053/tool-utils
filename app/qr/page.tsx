import type { Metadata } from "next";
import QrGenerator from "@/components/QrGenerator";
import ToolPage from "@/components/ToolPage";

export const metadata: Metadata = { title: "QR code", description: "Make a QR code for text, a web address or Wi-Fi login details." };

export default function Page() {
  return (
    <ToolPage id="qr">
      <QrGenerator />
    </ToolPage>
  );
}
