import { type Request, type Response, type NextFunction } from "express";

/**
 * Vercel Web Analytics middleware for Express
 *
 * This middleware provides two types of analytics:
 * 1. Client-side tracking: Injects the analytics script into HTML responses
 * 2. Server-side tracking: Available via the track() function from @vercel/analytics/server
 *
 * Note: Vercel Web Analytics is primarily designed for client-side tracking.
 * Since this is a Telegram bot API server serving JSON responses, the HTML
 * injection will only activate if HTML content is served in the future.
 *
 * For server-side event tracking in this API, you can use:
 * import { track } from '@vercel/analytics/server';
 * await track('event-name', { property: 'value' }, { request });
 *
 * Documentation: https://vercel.com/docs/analytics/quickstart
 */

const ANALYTICS_SCRIPT = `<script>
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
</script>
<script defer src="/_vercel/insights/script.js"></script>`;

/**
 * Middleware to inject Vercel Analytics script into HTML responses
 */
export function analyticsMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  // Store the original send function
  const originalSend = res.send;

  // Override the send function
  res.send = function (body: any): Response {
    // Only inject analytics into HTML responses
    if (
      res.getHeader("content-type")?.toString().includes("text/html") &&
      typeof body === "string" &&
      body.includes("</head>")
    ) {
      // Inject the analytics script before the closing head tag
      body = body.replace("</head>", `${ANALYTICS_SCRIPT}</head>`);
    }

    // Call the original send function
    return originalSend.call(this, body);
  };

  next();
}
