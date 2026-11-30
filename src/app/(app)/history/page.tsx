import { HistoryView } from "@/components/history/history-view";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "History · Flow",
};

export default function HistoryPage() {
  return <HistoryView />;
}
