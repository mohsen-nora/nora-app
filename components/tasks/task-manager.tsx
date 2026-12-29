"use client"

import { useEffect, useState } from "react"
import { CalendarClock, Check, Circle, ListTodo, Plus, RefreshCw, Trash2 } from "lucide-react"

type Task = { id: string; title: string; description: string; due_at: string | null; recurrence: string; status: string }
const repeatLabels: Record<string,string> = { none: "بدون تکرار", daily: "هر روز", weekly: "هر هفته", monthly: "هر ماه" }

function localDate(value: string | null) {
  if (!value) return "بدون زمان‌بندی"
  return new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
}

export function TaskManager() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [dueAt, setDueAt] = useState("")
  const [recurrence, setRecurrence] = useState("none")
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  async function load() {
    setLoading(true); setError("")
    try {
      const res = await fetch("/api/tasks", { cache: "no-store" })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "دریافت کارها ناموفق بود")
      setTasks(json.tasks || [])
    } catch (e) { setError(e instanceof Error ? e.message : "خطای نامشخص") }
    finally { setLoading(false) }
  }

  useEffect(() => { void load() }, [])

  async function addTask(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim() || busy) return
    setBusy(true); setError("")
    try {
      const res = await fetch("/api/tasks", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, description, due_at: dueAt ? new Date(dueAt).toISOString() : null, recurrence }) })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "ثبت کار ناموفق بود")
      setTasks((current) => [...current, json.task].sort((a,b) => (a.due_at || "9999").localeCompare(b.due_at || "9999")))
      setTitle(""); setDescription(""); setDueAt(""); setRecurrence("none")
    } catch (e) { setError(e instanceof Error ? e.message : "خطای نامشخص") }
    finally { setBusy(false) }
  }

  async function changeStatus(task: Task, status: string) {
    setBusy(true); setError("")
    try {
      const res = await fetch("/api/tasks", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: task.id, status }) })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "به‌روزرسانی ناموفق بود")
      setTasks((current) => current.map((item) => item.id === task.id ? json.task : item))
    } catch (e) { setError(e instanceof Error ? e.message : "خطای نامشخص") }
    finally { setBusy(false) }
  }

  async function removeTask(task: Task) {
    if (!window.confirm("این کار حذف شود؟")) return
    setBusy(true); setError("")
    try {
      const res = await fetch("/api/tasks", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: task.id }) })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "حذف ناموفق بود")
      setTasks((current) => current.filter((item) => item.id !== task.id))
    } catch (e) { setError(e instanceof Error ? e.message : "خطای نامشخص") }
    finally { setBusy(false) }
  }

  const pending = tasks.filter((task) => task.status === "pending" || task.status === "paused")
  const completed = tasks.filter((task) => task.status === "completed")

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/15 text-primary"><ListTodo className="h-5 w-5" /></span><div><h1 className="text-2xl font-bold">کارها و برنامه‌های نورا</h1><p className="mt-1 text-sm text-muted-foreground">کارهایت را ثبت و زمان‌بندی کن؛ این بخش پایه مدیریت وظایف نوراست.</p></div></div>
        <button onClick={() => void load()} className="rounded-xl border border-border p-2 hover:bg-muted" aria-label="به‌روزرسانی"><RefreshCw className="h-4 w-4" /></button>
      </div>

      <form onSubmit={addTask} className="rounded-2xl border border-border bg-card/70 p-4 sm:p-5">
        <h2 className="mb-4 flex items-center gap-2 font-semibold"><Plus className="h-4 w-4" />ثبت کار جدید</h2>
        <div className="grid gap-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={180} required placeholder="مثلاً پیگیری سفارش‌های بایس هوم" className="w-full rounded-xl border border-border bg-background px-3 py-3 text-sm outline-none focus:ring-2 focus:ring-primary" />
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="توضیحات (اختیاری)" className="w-full resize-y rounded-xl border border-border bg-background px-3 py-3 text-sm outline-none focus:ring-2 focus:ring-primary" />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-muted-foreground">زمان انجام<input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-3 text-sm text-foreground" /></label>
            <label className="text-xs text-muted-foreground">تکرار<select value={recurrence} onChange={(e) => setRecurrence(e.target.value)} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-3 text-sm text-foreground"><option value="none">بدون تکرار</option><option value="daily">هر روز</option><option value="weekly">هر هفته</option><option value="monthly">هر ماه</option></select></label>
          </div>
          <button disabled={busy || !title.trim()} className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground disabled:opacity-50"><Plus className="h-4 w-4" />ثبت کار</button>
        </div>
      </form>

      {error && <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">{error}</p>}
      <section className="rounded-2xl border border-border bg-card/50 p-4 sm:p-5">
        <h2 className="mb-3 font-semibold">در انتظار انجام <span className="text-xs text-muted-foreground">({pending.length})</span></h2>
        {loading ? <p className="py-6 text-center text-sm text-muted-foreground">در حال دریافت...</p> : pending.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">هنوز کاری ثبت نشده است.</p> : <ul className="divide-y divide-border">{pending.map((task) => <li key={task.id} className="flex items-start gap-3 py-3"><button disabled={busy} onClick={() => void changeStatus(task, "completed")} className="mt-1 rounded-full text-muted-foreground hover:text-emerald-400" aria-label="انجام شد"><Circle className="h-5 w-5" /></button><div className="min-w-0 flex-1"><p className="font-medium">{task.title}</p>{task.description && <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{task.description}</p>}<div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" />{localDate(task.due_at)}</span><span>{repeatLabels[task.recurrence] || repeatLabels.none}</span></div></div><button disabled={busy} onClick={() => void removeTask(task)} className="rounded-lg p-2 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-300" aria-label="حذف"><Trash2 className="h-4 w-4" /></button></li>)}</ul>}
      </section>

      {completed.length > 0 && <section className="rounded-2xl border border-border bg-card/50 p-4 sm:p-5"><h2 className="mb-3 font-semibold">انجام‌شده‌ها ({completed.length})</h2><ul className="divide-y divide-border">{completed.map((task) => <li key={task.id} className="flex items-center gap-3 py-3"><Check className="h-4 w-4 text-emerald-400" /><span className="min-w-0 flex-1 truncate text-sm text-muted-foreground line-through">{task.title}</span><button disabled={busy} onClick={() => void changeStatus(task, "pending")} className="text-xs text-primary hover:underline">بازگردانی</button><button disabled={busy} onClick={() => void removeTask(task)} className="rounded-lg p-2 text-muted-foreground hover:text-rose-300" aria-label="حذف"><Trash2 className="h-4 w-4" /></button></li>)}</ul></section>}
    </div>
  )
}
