/**
 * Independent server-side AI/connector gateways.
 * No Lovable or paid-provider endpoint/key is assumed by default.
 */
function requiredServerUrl(name: "AI_GATEWAY_URL" | "CONNECTOR_GATEWAY_URL"): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(name === "AI_GATEWAY_URL" ? "missing_ai_gateway_url" : "missing_connector_gateway_url");
  const url = new URL(value);
  if (url.protocol !== "https:" && url.hostname !== "localhost" && url.hostname !== "127.0.0.1") {
    throw new Error("gateway_url_must_use_https");
  }
  return value.replace(/[/]+$/, "");
}
export function aiChatCompletionsUrl(): string { return requiredServerUrl("AI_GATEWAY_URL"); }
export function connectorGatewayGithubUrl(): string { return requiredServerUrl("CONNECTOR_GATEWAY_URL"); }
export function aiApiKey(): string | undefined {
  const value = process.env.AI_GATEWAY_API_KEY?.trim();
  return value || undefined;
}
