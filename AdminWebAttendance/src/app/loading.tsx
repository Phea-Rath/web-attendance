import { ChomnenhLoader } from "@/components/ui/ChomnenhLoader";

export default function RootLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)]">
      <ChomnenhLoader size="lg" />
    </div>
  );
}
