import { useSearch } from "@tanstack/react-router";
import { HalachaPageWithVerticalTabs } from "@/components/halacha/HalachaPageWithVerticalTabs";

export function HalachaPage() {
  const { tab } = useSearch({ from: "/halacha" });
  return <HalachaPageWithVerticalTabs initialTab={tab} />;
}
