import { ChomnenhLoader } from "@/components/ui/ChomnenhLoader";

export default function ProtectedLoading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <ChomnenhLoader size="lg" />
    </div>
  );
}
