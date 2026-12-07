import { SimConnector } from '@omniops/collector';
import { createApp } from './app.ts';
import { devDirectory } from './auth.ts';
import { Store } from './store.ts';

/** Development entry point. Uses the dev principal directory and a simulated source. */
const port = Number(process.env['PORT'] ?? 8080);
const store = new Store(process.env['OMNIOPS_DB'] ?? ':memory:');
const { server } = createApp({
  store,
  directory: devDirectory(),
  connectorFor: () => {
    const c = new SimConnector();
    const now = Date.now();
    for (let i = 0; i < 8; i++) c.put({ id: `redis-${i}`, updatedAt: now - (i + 1) * 60_000, data: { nodes: 3, version: '7.2' } });
    return c;
  },
});
server.listen(port, () => console.log(`OmniOps API (dev) listening on :${port}`));
