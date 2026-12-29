import { NextResponse } from "next/server"
import { getSessionContext } from "@/lib/authz"
import { createClient } from "@/lib/supabase/server"

export const dynamic = "force-dynamic"

export async function GET() {
  const ctx = await getSessionContext()
  if (!ctx) return NextResponse.json({ error: "ابتدا وارد حساب شوید." }, { status: 401 })
  if (!ctx.profile?.nora_id) return NextResponse.json({ error: "حساب به نورا متصل نیست." }, { status: 403 })
  const supabase = await createClient()
  const { data, error } = await supabase.from("nora_tasks").select("*").eq("user_id", ctx.authUser.id).eq("nora_id", ctx.profile.nora_id).order("due_at", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }).limit(100)
  if (error) return NextResponse.json({ error: "دریافت کارها ناموفق بود." }, { status: 500 })
  return NextResponse.json({ tasks: data || [] })
}

export async function POST(request: Request) {
  const ctx = await getSessionContext()
  if (!ctx) return NextResponse.json({ error: "ابتدا وارد حساب شوید." }, { status: 401 })
  if (!ctx.profile?.nora_id) return NextResponse.json({ error: "حساب به نورا متصل نیست." }, { status: 403 })
  const body = await request.json().catch(() => null)
  const title = typeof body?.title === "string" ? body.title.trim().slice(0, 180) : ""
  const description = typeof body?.description === "string" ? body.description.trim().slice(0, 2000) : ""
  const dueAt = typeof body?.due_at === "string" && body.due_at ? new Date(body.due_at) : null
  const recurrence = ["none", "daily", "weekly", "monthly"].includes(body?.recurrence) ? body.recurrence : "none"
  if (!title) return NextResponse.json({ error: "عنوان کار را وارد کنید." }, { status: 400 })
  if (body?.due_at && (!dueAt || Number.isNaN(dueAt.getTime()))) return NextResponse.json({ error: "زمان‌بندی معتبر نیست." }, { status: 400 })
  const supabase = await createClient()
  const { data, error } = await supabase.from("nora_tasks").insert({ nora_id: ctx.profile.nora_id, user_id: ctx.authUser.id, title, description, due_at: dueAt?.toISOString() || null, recurrence }).select("*").single()
  if (error) return NextResponse.json({ error: "ثبت کار ناموفق بود." }, { status: 500 })
  await supabase.from("nora_activity_logs").insert({ nora_id: ctx.profile.nora_id, user_id: ctx.authUser.id, action: "task_created", metadata: { task_id: data.id, title } })
  return NextResponse.json({ task: data }, { status: 201 })
}

export async function PATCH(request: Request) {
  const ctx = await getSessionContext()
  if (!ctx) return NextResponse.json({ error: "ابتدا وارد حساب شوید." }, { status: 401 })
  const body = await request.json().catch(() => null)
  if (typeof body?.id !== "string" || !["pending", "completed", "paused"].includes(body?.status)) return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 400 })
  const supabase = await createClient()
  const { data, error } = await supabase.from("nora_tasks").update({ status: body.status, updated_at: new Date().toISOString() }).eq("id", body.id).eq("user_id", ctx.authUser.id).select("*").maybeSingle()
  if (error || !data) return NextResponse.json({ error: "به‌روزرسانی کار ناموفق بود." }, { status: 404 })
  return NextResponse.json({ task: data })
}

export async function DELETE(request: Request) {
  const ctx = await getSessionContext()
  if (!ctx) return NextResponse.json({ error: "ابتدا وارد حساب شوید." }, { status: 401 })
  const body = await request.json().catch(() => null)
  if (typeof body?.id !== "string") return NextResponse.json({ error: "شناسه کار معتبر نیست." }, { status: 400 })
  const supabase = await createClient()
  const { error } = await supabase.from("nora_tasks").delete().eq("id", body.id).eq("user_id", ctx.authUser.id)
  if (error) return NextResponse.json({ error: "حذف کار ناموفق بود." }, { status: 500 })
  return NextResponse.json({ ok: true })
}
