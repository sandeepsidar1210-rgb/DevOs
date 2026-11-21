import type { Metadata } from "next";
import { ModulePlaceholder } from "@/components/shared/module-placeholder";
import { getModule } from "@/config/modules";

const appModule = getModule("dsa");

export const metadata: Metadata = { title: appModule.title };

export default function DsaPage() {
  return <ModulePlaceholder module={appModule} />;
}
