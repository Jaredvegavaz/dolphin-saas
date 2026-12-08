import { DEFAULT_LOCALE } from "@dolphin/i18n";
import { cn } from "@dolphin/ui";

export default function HomePage() {
  return (
    <main className={cn("min-h-screen p-6")}>
      <h1>Dolphin ({DEFAULT_LOCALE})</h1>
    </main>
  );
}
