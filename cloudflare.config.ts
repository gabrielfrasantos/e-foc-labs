import { defineConfig } from 'cf/config';

// The public address is attached in Cloudflare, not here: a deployment could replace a DNS record without asking.
export default defineConfig({
  worker: { name: 'e-foc-labs', compatibilityDate: '2026-12-17', workersDev: false, previewUrls: false },
});
