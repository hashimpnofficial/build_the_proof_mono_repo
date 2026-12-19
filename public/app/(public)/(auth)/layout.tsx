import "../../auth.css";
import "../../auth-frame.css";
import { JoinBackdrop } from "@/components/auth/auth-ui";
import { ThemeRoot } from "@/components/layout/theme-root";

/** Sign in and sign up use the Astryx theme. The rest of the public site keeps its own styles. */
export default function AuthPagesLayout({ children }: { children: React.ReactNode }) {
  return <ThemeRoot><JoinBackdrop />{children}</ThemeRoot>;
}
