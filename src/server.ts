import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { createDb } from "./db.js";

const app = createApp({ db: await createDb(), now: () => new Date() });

serve({ fetch: app.fetch, port: 3000 });
