import "../auth.css";
import { ThemeRoot } from "@/components/layout/theme-root";

/** Signed-out pages use the Astryx theme. The workspace itself keeps its own styles. */
export default function AuthPagesLayout({ children }: { children: React.ReactNode }) {
  return <ThemeRoot>{children}</ThemeRoot>;
}
