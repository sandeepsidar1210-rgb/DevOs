import type { Metadata } from "next";
import { ModulePlaceholder } from "@/components/shared/module-placeholder";
import { getModule } from "@/config/modules";

const appModule = getModule("internships");

export const metadata: Metadata = { title: appModule.title };

export default function InternshipsPage() {
  return <ModulePlaceholder module={appModule} />;
}
