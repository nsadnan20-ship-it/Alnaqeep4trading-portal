import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { toast } from "sonner";
import { classifyAppError, shouldRetryQuery } from "@/lib/errors/app-error";
import { logError } from "@/lib/error-logger";

function reportOperationError(error: unknown, source: "query" | "mutation", operation?: string) {
  const classified = classifyAppError(error, { operation });
  toast.error(classified.message, {
    id: `global-${classified.kind}`,
    duration: classified.retryable ? 6_000 : 8_000,
  });
  void logError({
    message: `Global ${source} failure: ${classified.kind}`,
    source: `react_query.${source}`,
    meta: {
      referenceId: classified.referenceId,
      kind: classified.kind,
      status: classified.status,
      code: classified.code,
      operation,
    },
  });
}

export const getRouter = () => {
  // إعدادات افتراضية للاستعلامات: تقلّل الطلبات المكرّرة أثناء التنقّل والعودة
  // للتبويب دون تغيير أي سلوك أو بيانات (الاستعلامات الحسّاسة تحدّد سياستها بنفسها).
  const queryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) =>
        reportOperationError(error, "query", query.queryHash),
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) =>
        reportOperationError(
          error,
          "mutation",
          String(mutation.options.mutationKey ?? mutation.mutationId),
        ),
    }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: false,
        networkMode: "online",
        retry: shouldRetryQuery,
      },
      mutations: {
        // لا نكرر عمليات الكتابة آليًا لتفادي إنشاء سجل أو طلب مرتين.
        // العمليات التي تدعم العمل دون اتصال تمر عبر صندوق المزامنة المعرّف بهوية.
        networkMode: "online",
        retry: false,
      },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    // تحميل مسبق عند نية الفتح (لمس/تمرير) — يجعل التنقّل بين الشاشات فوريًا.
    defaultPreload: "intent",
    defaultPreloadDelay: 50,
    defaultPreloadStaleTime: 30_000,
  });

  return router;
};
