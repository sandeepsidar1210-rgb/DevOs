import type { Metadata } from "next";
import { ModulePlaceholder } from "@/components/shared/module-placeholder";
import { getModule } from "@/config/modules";

const appModule = getModule("projects");

export const metadata: Metadata = { title: appModule.title };

export default function ProjectsPage() {
  return <ModulePlaceholder module={appModule} />;
}
