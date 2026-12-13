import express from 'express';
import cookieParser from 'cookie-parser';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createAuth } from './auth.js';
import { ApiError, handleError } from './http.js';
import { issueRoutes, myIssues, projectIssues } from './issues.js';
import { Issue, Project, statuses } from './models.js';
import { accessibleProjects, projectRoutes } from './projects.js';

export function createApp(config) {
  const app = express();
  const api = express.Router();
  const auth = createAuth(config);
  app.disable('x-powered-by');

  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('Origin') !== config.origin) {
      throw new ApiError(403, 'Request origin is not allowed');
    }
    next();
  });
  api.use(express.json({ limit: '64kb' }), cookieParser());
  api.get('/health', (req, res) => {
    const ready = Project.db.readyState === 1;
    res.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'unavailable' });
  });
  api.use('/auth', auth.router);
  api.use('/projects', auth.authenticate, projectRoutes(projectIssues));
  api.use('/issues', auth.authenticate, issueRoutes);
  api.get('/users/me/issues', auth.authenticate, myIssues);
  api.get('/dashboard/stats', auth.authenticate, async (req, res) => {
    const projects = await Project.find(accessibleProjects(req.user._id)).distinct('_id');
    const counts = await Issue.aggregate([
      { $match: { projectId: { $in: projects } } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    const byStatus = Object.fromEntries(statuses.map((status) => [status, 0]));
    for (const { _id, count } of counts) byStatus[_id] = count;
    res.json({
      totalProjects: projects.length,
      totalIssues: counts.reduce((total, { count }) => total + count, 0),
      byStatus,
    });
  });
  api.use((req, res) => res.status(404).json({ error: 'API route not found' }));
  app.use('/api', api);

  const dist = fileURLToPath(new URL('../../client/dist/', import.meta.url));
  const index = fileURLToPath(new URL('../../client/dist/index.html', import.meta.url));
  if (existsSync(index)) {
    app.use(express.static(dist));
    app.get('/{*path}', (req, res, next) => {
      if (!req.accepts('html') || req.path.startsWith('/assets/')) return next();
      res.sendFile(index);
    });
  }
  app.use(handleError);
  return app;
}
