import { redirect } from "next/navigation";

export default function HomePage() {
  // This workspace is the local pilot companion, not the production checkout.
  redirect("/aceite-piloto");
}
