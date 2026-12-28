import { createFileRoute } from "@tanstack/react-router";
import { useState, useRef, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { askAiAssistant } from "@/lib/ai-assistant.functions";
import { toast } from "sonner";
import { Send, MessageSquare, Sparkles } from "lucide-react";

export const Route = createFileRoute("/admin/ai/assistant")({
  component: AiAssistant,
});

type Msg = { role: "user" | "assistant"; content: string };

function AiAssistant() {
  const ask = useServerFn(askAiAssistant);
  const [messages, setMessages] = useState<Msg[]>([
    { role: "assistant", content: "أهلاً بك في المساعد الذكي لبوابة العامري. اسألني عن المبيعات، المخزون، أو التوصيات." },
  ]);
  const [input, setInput] = useState("");
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => { boxRef.current?.scrollTo({ top: boxRef.current.scrollHeight, behavior: "smooth" }); }, [messages]);

  const send = useMutation({
    mutationFn: async (text: string) => {
      const next: Msg[] = [...messages, { role: "user", content: text }];
      setMessages(next);
      const r = await ask({ data: { messages: next.slice(-10) } });
      setMessages((m) => [...m, { role: "assistant", content: r.answer }]);
    },
    onError: (e: any) => toast.error(e.message ?? "فشل الاتصال بالمساعد"),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const t = input.trim();
    if (!t || send.isPending) return;
    setInput("");
    send.mutate(t);
  };

  const suggestions = [
    "ما أفضل 5 أصناف مبيعاً؟",
    "أعطني قائمة الأصناف قريبة النفاد",
    "اقترح 3 مهام تحسينية للأسبوع القادم",
  ];

  return (
    <div className="w-full">
      <div className="rounded-xl border bg-white flex flex-col h-[calc(100vh-8rem)] w-full">
        <div className="p-3 border-b font-bold text-sm flex items-center gap-2"><MessageSquare className="w-4 h-4" /> المساعد الذكي</div>
        <div ref={boxRef} className="flex-1 overflow-y-auto p-4 md:p-6">
          <div className="max-w-4xl mx-auto space-y-4">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === "user" ? "justify-start" : "justify-end"}`}>
                <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap leading-relaxed ${m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
                  {m.content}
                </div>
              </div>
            ))}
            {send.isPending && <div className="text-xs text-muted-foreground text-center">جارٍ التفكير...</div>}
          </div>
        </div>
        <div className="border-t p-3 md:p-4">
          <div className="max-w-4xl mx-auto space-y-2">
            <div className="flex flex-wrap gap-1">
              {suggestions.map((s) => (
                <button key={s} onClick={() => { setInput(s); }} className="text-xs bg-muted hover:bg-muted/70 rounded-full px-2 py-1 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" /> {s}
                </button>
              ))}
            </div>
            <form onSubmit={submit} className="flex gap-2">
              <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="اكتب سؤالك..." className="flex-1 border rounded-lg h-11 px-3 text-sm" />
              <button type="submit" disabled={send.isPending} className="bg-primary text-primary-foreground px-5 rounded-lg font-bold flex items-center gap-1 disabled:opacity-50">
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
