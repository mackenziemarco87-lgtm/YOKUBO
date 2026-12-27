// Accept Google review destinations only. Never fetch the URL from the server.
export function googleReviewUrl(value: string): string | null {
  if (!value || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    const host = url.hostname.toLowerCase();
    const path = url.pathname;
    const allowed = (host === "g.page" && path.length > 1)
      || (host === "maps.app.goo.gl" && path.length > 1)
      || (host === "search.google.com" && path === "/local/writereview")
      || ((host === "www.google.com" || host === "google.com") && (path === "/maps" || path.startsWith("/maps/")))
      || (host === "maps.google.com" && path === "/");
    return allowed ? url.toString() : null;
  } catch { return null; }
}
