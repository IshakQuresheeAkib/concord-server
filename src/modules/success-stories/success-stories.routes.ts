import { type Request, type Response, Router } from 'express';
import type { SuccessStoriesRepository } from './success-stories.repository.js';

export function createSuccessStoriesRouter(
  repo: SuccessStoriesRepository,
): Router {
  const router = Router();

  router.get('/success-stories', async (_req: Request, res: Response) => {
    const stories = await repo.findAll();
    res.status(200).json(stories);
  });

  return router;
}
