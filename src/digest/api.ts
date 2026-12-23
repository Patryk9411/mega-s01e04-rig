import { Hono } from 'hono';
import type { ReadNight } from './types.js';

export function digestApi(runsDir: string, readNight: ReadNight) {
  const app = new Hono();

  app.get('/:night', (c) => {
    const digest = readNight(runsDir, c.req.param('night'));

    if (digest === null) {
      return c.json({ error: 'night not found' }, 404);
    }

    return c.json(digest);
  });

  return app;
}
