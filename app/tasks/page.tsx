import { redirect } from "next/navigation"
import { getSessionContext } from "@/lib/authz"
import { AppShell } from "@/components/app-shell"
import { TaskManager } from "@/components/tasks/task-manager"

export const dynamic = "force-dynamic"

export default async function TasksPage() {
  const ctx = await getSessionContext()
  if (!ctx) redirect("/auth/login?next=/tasks")
  return (
    <AppShell email={ctx.authUser.email} role={ctx.profile?.role} isOwner={ctx.isOwner} active="tasks">
      <TaskManager />
    </AppShell>
  )
}
