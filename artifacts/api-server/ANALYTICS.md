# Vercel Web Analytics Integration

This project has Vercel Web Analytics configured for both client-side and server-side tracking.

## Package

- **Package**: `@vercel/analytics` (v2.0.1)
- **Documentation**: https://vercel.com/docs/analytics/quickstart

## Current Setup

### Client-Side Tracking

The analytics middleware (`src/middlewares/analytics.ts`) automatically injects the Vercel Analytics script into any HTML responses. This is configured in `src/app.ts`:

```typescript
import { analyticsMiddleware } from "./middlewares/analytics";
app.use(analyticsMiddleware);
```

**Note**: Since this is an API server that primarily serves JSON responses, client-side tracking will only be active if HTML pages are served.

### Server-Side Tracking (Optional)

For server-side event tracking in your API routes, you can use the `track()` function from `@vercel/analytics/server`:

```typescript
import { track } from "@vercel/analytics/server";

// Example: Track a custom event in your route handler
router.post("/api/some-action", async (req, res) => {
  try {
    // Your business logic here
    const result = await performAction();
    
    // Track the event (optional - only if you need custom server-side events)
    await track("action-performed", {
      userId: req.user?.id,
      success: true,
    }, {
      request: req,
    });
    
    res.json({ success: true, result });
  } catch (error) {
    await track("action-failed", {
      error: error.message,
    }, {
      request: req,
    });
    
    res.status(500).json({ error: "Failed to perform action" });
  }
});
```

## Environment Variables

When deployed to Vercel, the following environment variables are automatically available:

- `VERCEL_URL`: Your deployment URL
- `VERCEL_WEB_ANALYTICS_ENDPOINT`: Analytics endpoint (optional)
- `VERCEL_WEB_ANALYTICS_DISABLE_LOGS`: Disable analytics logs (optional)
- `VERCEL_AUTOMATION_BYPASS_SECRET`: Bypass secret for automation (optional)

## Enabling Analytics in Vercel Dashboard

1. Go to your project in the [Vercel Dashboard](https://vercel.com/dashboard)
2. Navigate to the "Analytics" tab
3. Click "Enable Web Analytics"
4. Deploy your application

After deployment, analytics data will start appearing in your Vercel dashboard.

## Development Mode

Analytics tracking is **automatically disabled** in development mode to prevent polluting production data.

## Privacy

Vercel Web Analytics is privacy-friendly and does not use cookies. It tracks visitor data through request hashing and complies with privacy regulations.
