import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";

export const Route = createFileRoute("/admin/ai/tasks")({
  component: AiTasks,
});

function AiTasks() {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState("medium");
  const [due, setDue] = useState("");

  const { data: tasks } = useQuery({
    queryKey: ["ai-tasks"],
    queryFn: async () => (await supabase.from("ai_tasks").select("*").order("created_at", { ascending: false }).limit(200)).data ?? [],
  });

  const add = useMutation({
    mutationFn: async () => {
      if (!title.trim()) throw new Error("أدخل عنوان المهمة");
      const { data: user } = await supabase.auth.getUser();
      const { error } = await supabase.from("ai_tasks").insert({
        title, priority, due_date: due || null, source: "manual", created_by: user.user?.id,
      });
      if (error) throw error;
    },
    onSuccess: () => { setTitle(""); setDue(""); toast.success("تمت الإضافة"); qc.invalidateQueries({ queryKey: ["ai-tasks"] }); },
    onError: (e: any) => toast.error(e.message ?? "فشل"),
  });

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.from("ai_tasks").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ai-tasks"] }),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("ai_tasks").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ai-tasks"] }),
  });

  return (
    <div className="space-y-3">
      <div className="rounded-xl border p-3 bg-white grid md:grid-cols-4 gap-2">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="عنوان المهمة" className="md:col-span-2 border rounded-lg h-10 px-2" />
        <select value={priority} onChange={(e) => setPriority(e.target.value)} className="border rounded-lg h-10 px-2">
          <option value="low">منخفضة</option><option value="medium">متوسطة</option><option value="high">عالية</option><option value="urgent">عاجلة</option>
        </select>
        <div className="flex gap-2">
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="flex-1 border rounded-lg h-10 px-2" />
          <button onClick={() => add.mutate()} className="bg-primary text-primary-foreground px-3 rounded-lg font-bold flex items-center gap-1"><Plus className="w-4 h-4" /></button>
        </div>
      </div>

      <div className="space-y-2">
        {(tasks ?? []).map((t: any) => (
          <div key={t.id} className="rounded-xl border p-3 bg-white flex items-center justify-between gap-2">
            <div>
              <div className="font-semibold text-sm">{t.title}</div>
              <div className="text-xs text-muted-foreground">
                {t.priority} • {t.status} {t.due_date ? `• استحقاق: ${t.due_date}` : ""} {t.source === "ai_generated" ? "• من الذكاء الاصطناعي" : ""}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <select value={t.status} onChange={(e) => setStatus.mutate({ id: t.id, status: e.target.value })} className="border rounded-lg h-8 text-xs">
                <option value="pending">قيد الانتظار</option>
                <option value="in_progress">جارية</option>
                <option value="done">منجزة</option>
                <option value="cancelled">ملغاة</option>
              </select>
              <button onClick={() => del.mutate(t.id)} className="text-destructive hover:bg-destructive/10 p-2 rounded"><Trash2 className="w-4 h-4" /></button>
            </div>
          </div>
        ))}
        {!tasks?.length && <div className="p-6 text-center text-sm text-muted-foreground rounded-xl border bg-white">لا توجد مهام</div>}
      </div>
    </div>
  );
}
