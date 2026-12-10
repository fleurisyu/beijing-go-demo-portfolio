import { sameSite } from "./amap-js";

// These public map lookups serve both first-party planner UIs from the existing Beta map configuration.
const beta = "https://beta.example.invalid";
const preview = "https://preview.example.invalid";
export function plannerMapEndpoint(handler: (request: Request) => Promise<Response>) {
  return async (request: Request) => {
    const url = new URL(request.url);
    const shared = url.origin === beta && request.headers.get("origin") === preview;
    if (!shared && !sameSite(request,url)) return new Response(null,{status:403});
    const response = shared && request.method === "OPTIONS" ? new Response(null,{status:204}) : await handler(request);
    if (shared) {
      response.headers.set("access-control-allow-origin",preview);
      response.headers.set("access-control-allow-methods","POST");
      response.headers.set("access-control-allow-headers","content-type");
      response.headers.append("vary","Origin");
    }
    return response;
  };
}
