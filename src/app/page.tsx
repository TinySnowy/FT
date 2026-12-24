import Radar from "@/components/Radar";
import data from "../../data/signals.json";
import type { Dataset } from "@/lib/types";

export default function Page() {
  return <Radar data={data as Dataset} />;
}
