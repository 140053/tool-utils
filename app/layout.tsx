import type { Metadata } from "next";
import AppShell from "@/components/AppShell";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Tool Utils", template: "%s · Tool Utils" },
  description:
    "Browser tools for library work and thesis research: QR codes, barcodes, PDF page organizer, e-signature, ANOVA and feed formulation calculators. Nothing is uploaded.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
