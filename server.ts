import express, { Application, Request, Response } from 'express';
import { createServer } from 'http';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

dotenv.config();

const __dirname = dirname(fileURLToPath(import.meta.url));
const MODE = process.env.NODE_ENV || 'development';
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || 'localhost';

export interface ServerConfig {
  PAYRANGE_OPERATOR_API_KEY: string;
  PAYRANGE_OPERATOR_API_URL: string;
  GEMINI_API_KEY: string;
}

const SDK_CONFIG: ServerConfig = {
  PAYRANGE_OPERATOR_API_KEY: process.env.PAYRANGE_OPERATOR_API_KEY || '',
  PAYRANGE_OPERATOR_API_URL:
    process.env.PAYRANGE_OPERATOR_API_URL ||
    'https://api.payrange.com/operator/v1/sessions',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
};

export function createExpressApp(
  config: ServerConfig = SDK_CONFIG,
  fetchImpl: typeof global.fetch = global.fetch
): Application {
  const app: Application = express();
  app.use(express.json());

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({
      status: 'healthy',
      server_time: Date.now(),
      environment: MODE,
      payrange_proxy_configured: !!config.PAYRANGE_OPERATOR_API_KEY,
      gemini_configured: !!config.GEMINI_API_KEY,
    });
  });

  app.post('/api/payrange/sessions', async (req: Request, res: Response) => {
    try {
      const { device_id, mode = 'operator_proxy', custom_url, amount } = req.body;

      if (!device_id) {
        return res.status(400).json({ success: false, error: 'device_id is required' });
      }

      let apiUrl = config.PAYRANGE_OPERATOR_API_URL;

      if (mode === 'custom_backend') {
        if (!custom_url) {
          return res.status(400).json({ success: false, error: 'custom_url is required for custom_backend mode' });
        }
        // Reuse your existing HTTPS/private-host validator from payrangeToken168.ts here
        apiUrl = custom_url;
      } else if (!config.PAYRANGE_OPERATOR_API_KEY) {
        return res.status(503).json({ success: false, error: 'PAYRANGE_OPERATOR_API_KEY not configured' });
      }

      const response = await fetchImpl(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.PAYRANGE_OPERATOR_API_KEY}`,
        },
        body: JSON.stringify({ device_id, amount: amount ?? 100, timestamp: Date.now() }),
      });

      if (!response.ok) {
        const details = await response.text().catch(() => 'Unknown error');
        return res.status(response.status).json({ success: false, error: `PayRange API returned ${response.status}`, details });
      }

      const sessionData = await response.json() as { session_token?: string; device_id?: string };
      if (!sessionData.session_token) {
        return res.status(502).json({ success: false, error: 'Missing session_token in upstream response' });
      }

      return res.status(200).json({
        success: true,
        session_token: sessionData.session_token,
        device_id: sessionData.device_id ?? device_id,
        timestamp: Date.now(),
      });
    } catch (error) {
      return res.status(500).json({ success: false, error: error instanceof Error ? error.message : 'Unknown error' });
    }
  });

  return app;
}

// --- bootstrap (not executed when imported by tests) ---
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const app = createExpressApp();
  if (MODE === 'production') {
    app.use(express.static(join(__dirname, '../dist')));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(join(__dirname, '../dist/index.html'));
    });
  }
  createServer(app).listen(PORT, HOST, () => {
    console.log(`[Server] http://${HOST}:${PORT} (${MODE})`);
    console.log(`[Config] PayRange proxy: ${SDK_CONFIG.PAYRANGE_OPERATOR_API_KEY ? '✓' : '✗'}`);
    console.log(`[Config] Gemini: ${SDK_CONFIG.GEMINI_API_KEY ? '✓' : '✗'}`);
  });
}
