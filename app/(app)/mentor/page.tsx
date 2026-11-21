import type { Metadata } from "next";
import { ModulePlaceholder } from "@/components/shared/module-placeholder";
import { getModule } from "@/config/modules";

const appModule = getModule("mentor");

export const metadata: Metadata = { title: appModule.title };

export default function MentorPage() {
  return <ModulePlaceholder module={appModule} />;
}
