import { redirect } from "next/navigation";

/** The texts are now edited inside each template: old links land there */
export default function PrintTextsPage() {
  redirect("/settings/print-templates");
}
