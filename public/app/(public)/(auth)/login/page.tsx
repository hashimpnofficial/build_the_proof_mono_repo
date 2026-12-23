import { SignIn } from "@/components/public/sign-in";
export const metadata = { title: "Sign in", description: "Sign in to your Proof Builder or Company workspace." };
export default async function Page({ searchParams }: { searchParams: Promise<{ role?: string | string[] }> }) {
  return <SignIn start={(await searchParams).role === "COMPANY_USER" ? "company" : "builder"} />;
}
