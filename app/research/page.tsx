import { redirect } from "next/navigation";

// The research tools are listed on the overview page.
export default function ResearchIndex() {
  redirect("/#research");
}
