import { Router } from 'express';
import { z } from 'zod';
import { Issue, Project, User } from './models.js';
import { ApiError, email, id, parse, patchOf, requiredText, text } from './http.js';

const projectBody = z.strictObject({ name: requiredText(100), description: text(2000).optional() });
const projectPatch = patchOf(projectBody);
const memberBody = z.strictObject({ email });
const projectDetails = (query) => query.select('-__v').populate('members', 'name email');

export const accessibleProjects = (userId) => ({ $or: [{ owner: userId }, { members: userId }] });
export const isOwner = (project, user) => project.owner.equals(user._id);

export async function findProject(projectId, user, session = null) {
  const project = await Project.findOne({ _id: projectId, ...accessibleProjects(user._id) }).session(session);
  if (!project) throw new ApiError(404, 'Project not found');
  return project;
}

export async function loadProject(req, res, next) {
  req.project = await findProject(parse(id, req.params.id), req.user);
  next();
}

function requireOwner(req, res, next) {
  if (!isOwner(req.project, req.user)) throw new ApiError(403, 'Only the project owner can do that');
  next();
}

export function projectRoutes(projectIssueRoutes) {
  const router = Router();

  router.get('/', async (req, res) => {
    res.json(await Project.find(accessibleProjects(req.user._id)).select('-__v').sort({ createdAt: -1, _id: -1 }));
  });
  router.post('/', async (req, res) => {
    const fields = parse(projectBody, req.body);
    const { _id } = await Project.create({ ...fields, owner: req.user._id, members: [req.user._id] });
    res.status(201).json(await projectDetails(Project.findById(_id)));
  });

  router.use('/:id', loadProject);
  router.use('/:id/issues', projectIssueRoutes);
  router.get('/:id', async (req, res) => {
    const project = await projectDetails(Project.findById(req.project._id));
    if (!project) throw new ApiError(404, 'Project not found');
    res.json(project);
  });
  router.patch('/:id', requireOwner, async (req, res) => {
    const fields = parse(projectPatch, req.body);
    const project = await projectDetails(Project.findByIdAndUpdate(req.project._id, fields, { returnDocument: 'after' }));
    if (!project) throw new ApiError(404, 'Project not found');
    res.json(project);
  });
  router.post('/:id/members', requireOwner, async (req, res) => {
    const { email } = parse(memberBody, req.body);
    const member = await User.findOne({ email }).select('_id');
    if (!member) throw new ApiError(404, 'No registered user has that email');
    const project = await projectDetails(Project.findByIdAndUpdate(
      req.project._id, { $addToSet: { members: member._id } }, { returnDocument: 'after' },
    ));
    if (!project) throw new ApiError(404, 'Project not found');
    res.json(project);
  });
  router.delete('/:id', requireOwner, async (req, res) => {
    const projectId = req.project._id;
    await Project.db.transaction(async (session) => {
      const result = await Project.deleteOne({ _id: projectId }, { session });
      if (!result.deletedCount) throw new ApiError(404, 'Project not found');
      await Issue.deleteMany({ projectId }, { session });
    });
    res.status(204).end();
  });

  return router;
}
