"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { InlineAlert } from "@/components/shared/inline-alert";
import { SectionCard } from "@/components/shared/section-card";
import { useDialogState } from "@/hooks/use-dialog-state";
import { cn } from "@/lib/utils";
import { deleteConversationAction } from "../actions";

interface Conversation {
  id: string;
  title: string;
}

export function ConversationList({ conversations, currentId }: { conversations: Conversation[]; currentId: string | null }) {
  const router = useRouter();
  const dialog = useDialogState<{ type: "delete"; conversation: Conversation }>();
  const [error, setError] = useState<string | null>(null);
  const target = dialog.target?.conversation;

  async function remove(id: string) {
    const result = await deleteConversationAction(id);
    if (!result.ok) setError(result.message ?? "Couldn't delete the conversation.");
    else if (id === currentId) router.replace("/mentor");
  }

  return (
    <SectionCard
      title="Conversations"
      action={
        <Button asChild size="sm" variant="outline">
          <Link href="/mentor">
            <Plus /> New
          </Link>
        </Button>
      }
    >
      <InlineAlert message={error} onDismiss={() => setError(null)} />
      {conversations.length === 0 ? (
        <p className="text-sm text-muted-foreground">No conversations yet.</p>
      ) : (
        <ul className="-mx-2 max-h-56 overflow-y-auto">
          {conversations.map((c) => (
            <li key={c.id} className="flex items-center gap-1">
              <Link
                href={`/mentor?c=${c.id}`}
                aria-current={c.id === currentId ? "page" : undefined}
                className={cn("min-w-0 flex-1 truncate rounded px-2 py-1.5 text-sm hover:bg-accent", c.id === currentId ? "bg-accent" : "text-muted-foreground")}
              >
                {c.title}
              </Link>
              <Button variant="ghost" size="icon-xs" aria-label={`Delete "${c.title}"`} onClick={() => dialog.open({ type: "delete", conversation: c })}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={dialog.isOpen("delete")}
        onOpenChange={(open) => !open && dialog.close()}
        title="Delete conversation?"
        description={target && `“${target.title}” and its messages will be permanently deleted.`}
        confirmLabel="Delete"
        destructive
        onConfirm={() => (target ? remove(target.id) : undefined)}
      />
    </SectionCard>
  );
}
