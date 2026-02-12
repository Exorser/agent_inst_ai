import express, { Request, Response } from 'express';
const router = express.Router();

let shouldExitInteractions = false;

export function getShouldExitInteractions() {
  return shouldExitInteractions;
}

router.post('/exit-interactions', async (_req: Request, res: Response) => {
  shouldExitInteractions = true;
  res.json({ success: true, message: 'Exiting interactions requested.' });
});
