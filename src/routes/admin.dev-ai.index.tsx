import { createFileRoute } from "@tanstack/react-router";
import { useState, useRef, useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  chatDevAi, listDevAiConversations, getDevAiConversation,
  createDevAiConversation, deleteDevAiConversation, proposeDevAiPatch,
} from "@/lib/dev-ai.functions";
import { toast } from "sonner";
import { Send, Plus, Trash2, Sparkles, FileCheck2, MessageSquare } from "lucide-react";

export const Route = createFileRoute("/admin/dev-ai/")({
  component: DevAiChat,
});

function DevAiChat() {
  const qc = useQueryClient();
  const listFn = useServerFn(listDevAiConversations);
  const getFn = useServerFn(getDevAiConversation);
  const createFn = useServerFn(createDevAiConversation);
  const delFn = useServerFn(deleteDevAiConversation);
  const chatFn = useServerFn(chatDevAi);
  const proposeFn = useServerFn(proposeDevAiPatch);

  const convs = useQuery({ queryKey: ["dev-ai-convs"], queryFn: () => listFn() });
  const [activeId, setActiveId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // pick first or create
  useEffect(() => {
    if (!convs.data) return;
    if (!activeId) {
      const first = convs.data.conversations[0];
      if (first) setActiveId(first.id);
    }
  }, [convs.data, activeId]);

  const conv = useQuery({
    queryKey: ["dev-ai-conv", activeId],
    enabled: !!activeId,
    queryFn: () => getFn({ data: { id: activeId! } }),
  });

  useEffect(() => {
    boxRef.current?.scrollTo({ top: boxRef.current.scrollHeight, behavior: "smooth" });
  }, [conv.data?.messages?.length]);

  useEffect(() => { inputRef.current?.focus(); }, [activeId]);

  const newConv = useMutation({
    mutationFn: async () => (await createFn({ data: {} })).conversation,
    onSuccess: (c) => { setActiveId(c.id); qc.invalidateQueries({ queryKey: ["dev-ai-convs"] }); },
  });

  const removeConv = useMutation({
    mutationFn: async (id: string) => delFn({ data: { id } }),
    onSuccess: () => { setActiveId(null); qc.invalidateQueries({ queryKey: ["dev-ai-convs"] }); },
  });

  const send = useMutation({
    mutationFn: async (text: string) => {
      let id = activeId;
      if (!id) {
        const c = (await createFn({ data: {} })).conversation;
        id = c.id;
        setActiveId(id);
      }
      return chatFn({ data: { conversationId: id!, message: text } });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["dev-ai-conv", activeId] });
      qc.invalidateQueries({ queryKey: ["dev-ai-convs"] });
      setTimeout(() => inputRef.current?.focus(), 30);
    },
    onError: (e: any) => toast.error(e?.message ?? "فشل الاتصال بالمساعد"),
  });

  const savePatch = useMutation({
    mutationFn: async (payload: any) => proposeFn({ data: {
      conversationId: activeId ?? undefined,
      title: payload.title,
      description: payload.description,
      category: payload.category,
      risk_level: payload.risk_level ?? "low",
      files_touched: Array.isArray(payload.files_touched) ? payload.files_touched : [],
      diff: payload.diff,
    }}),
    onSuccess: () => toast.success("تم حفظ التعديل المقترح — راجعه في تبويب التعديلات"),
    onError: (e: any) => toast.error(e?.message ?? "فشل الحفظ"),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const t = input.trim();
    if (!t || send.isPending) return;
    setInput("");
    send.mutate(t);
  };

  const suggestions = [
    "حلّل آخر الأخطاء واقترح إصلاحات مرتبة بالأولوية",
    "راجع أمان RLS للجداول الحساسة واقترح تحسينات",
    "اقترح تحسينات أداء لصفحة /shop مع تقدير التأثير",
    "أعطني خطة تحسين مزامنة Onyx Pro مع خطوات التراجع",
  ];

  const extractPatch = (content: string): any | null => {
    const m = content.match(/```patch\s*([\s\S]*?)```/);
    if (!m) return null;
    try { return JSON.parse(m[1].trim()); } catch { return null; }
  };

  return (
    <div className="flex gap-3 h-[calc(100vh-8rem)]">
      {/* Conversations sidebar */}
      <div className="w-64 shrink-0 rounded-xl border bg-white flex flex-col">
        <div className="p-2 border-b flex items-center gap-1">
          <button onClick={() => newConv.mutate()} className="flex-1 flex items-center justify-center gap-1 bg-primary text-primary-foreground rounded-lg h-9 text-sm font-bold">
            <Plus className="w-4 h-4" /> محادثة جديدة
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {(convs.data?.conversations ?? []).map((c: any) => (
            <div key={c.id} className={`group flex items-center gap-1 rounded-lg text-sm ${activeId === c.id ? "bg-primary/10" : "hover:bg-muted"}`}>
              <button onClick={() => setActiveId(c.id)} className="flex-1 text-right px-2 py-1.5 truncate">
                <MessageSquare className="w-3 h-3 inline ml-1 opacity-60" />
                {c.title}
              </button>
              <button onClick={() => { if (confirm("حذف المحادثة؟")) removeConv.mutate(c.id); }} className="opacity-0 group-hover:opacity-100 p-1 text-destructive">
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
          {(convs.data?.conversations ?? []).length === 0 && (
            <div className="text-xs text-muted-foreground p-2 text-center">لا توجد محادثات — ابدأ واحدة جديدة</div>
          )}
        </div>
      </div>

      {/* Chat */}
      <div className="flex-1 rounded-xl border bg-white flex flex-col min-w-0">
        <div className="p-3 border-b font-bold text-sm flex items-center gap-2">
          <Sparkles className="w-4 h-4" /> المساعد البرمجي للمطور
        </div>
        <div ref={boxRef} className="flex-1 overflow-y-auto p-4 md:p-6">
          <div className="max-w-4xl mx-auto space-y-4">
            {!activeId && (
              <div className="text-center text-muted-foreground text-sm">اختر محادثة أو ابدأ واحدة جديدة</div>
            )}
            {(conv.data?.messages ?? []).map((m: any, i: number) => {
              const patch = m.role === "assistant" ? extractPatch(m.content) : null;
              return (
                <div key={i} className={`flex ${m.role === "user" ? "justify-start" : "justify-end"}`}>
                  <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap leading-relaxed ${m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                    {m.content}
                    {patch && (
                      <div className="mt-3 p-2 bg-white/70 rounded-lg border border-amber-300">
                        <div className="text-xs font-bold mb-1 flex items-center gap-1 text-amber-800">
                          <FileCheck2 className="w-3 h-3" /> تعديل مقترح: {patch.title}
                        </div>
                        <div className="text-[11px] text-slate-600 mb-2">
                          الخطر: {patch.risk_level || "low"} · التصنيف: {patch.category || "-"}
                        </div>
                        <button
                          onClick={() => savePatch.mutate(patch)}
                          disabled={savePatch.isPending}
                          className="text-xs bg-amber-600 text-white rounded px-2 py-1 disabled:opacity-50"
                        >
                          حفظ للمراجعة والاعتماد
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {send.isPending && <div className="text-xs text-muted-foreground text-center">جارٍ التفكير...</div>}
          </div>
        </div>
        <div className="border-t p-3 md:p-4">
          <div className="max-w-4xl mx-auto space-y-2">
            <div className="flex flex-wrap gap-1">
              {suggestions.map((s) => (
                <button key={s} onClick={() => setInput(s)} className="text-xs bg-muted hover:bg-muted/70 rounded-full px-2 py-1">
                  {s}
                </button>
              ))}
            </div>
            <form onSubmit={submit} className="flex gap-2 items-end">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(e as any); } }}
                placeholder="اسأل عن خطأ، اطلب مراجعة، أو اقترح تحسينًا..."
                rows={2}
                className="flex-1 border rounded-lg px-3 py-2 text-sm resize-none"
              />
              <button type="submit" disabled={send.isPending} className="bg-primary text-primary-foreground px-5 h-11 rounded-lg font-bold flex items-center gap-1 disabled:opacity-50">
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
