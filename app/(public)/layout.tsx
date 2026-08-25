import { PublicFooter, PublicHeader } from "@/components/layout/public-shell";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return <><PublicHeader/>{children}<PublicFooter/></>;
}
