import { LiveProvider } from "@/lib/live";
import Shell from "@/components/shell";

export default function PainelLayout({ children }: { children: React.ReactNode }) {
  return (
    <LiveProvider>
      <Shell>{children}</Shell>
    </LiveProvider>
  );
}
