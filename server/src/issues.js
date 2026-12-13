import { Router } from 'express';
import { z } from 'zod';
import { Issue, Project, nextStatus, priorities, statuses, types } from './models.js';
import { ApiError, id, parse, patchOf, requiredText, text } from './http.js';
import { accessibleProjects, findProject, isOwner } from './projects.js';

const issueBody = z.strictObject({
  title: requiredText(140),
  description: text(10000).optional(),
  type: z.enum(types),
  priority: z.enum(priorities),
  assignee: id.nullable().optional(),
});
const issuePatch = patchOf(issueBody.extend({ status: z.enum(statuses) }));
const filters = z.strictObject({
  q: text(100).optional(),
  status: z.enum(statuses).optional(),
  priority: z.enum(priorities).optional(),
  assignee: z.union([z.literal('unassigned'), id]).optional(),
});
const issueDetails = (query) => query.select('-__v').populate('assignee reportedBy', 'name');

function validateAssignee(assignee, project) {
  if (assignee && !project.owner.equals(assignee) && !project.members.some((member) => member.equals(assignee))) {
    throw new ApiError(400, 'Assignee must be a project member');
  }
}

export const projectIssues = Router();
projectIssues.get('/', async (req, res) => {
  const { q, status, priority, assignee } = parse(filters, req.query);
  const match = { projectId: req.project._id };
  if (status) match.status = status;
  if (priority) match.priority = priority;
  if (assignee) match.assignee = assignee === 'unassigned' ? null : assignee;
  if (q) {
    const pattern = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    match.$or = [{ title: pattern }, { description: pattern }];
  }
  res.json(await issueDetails(Issue.find(match).sort({ createdAt: -1, _id: -1 })));
});
projectIssues.post('/', async (req, res) => {
  const fields = parse(issueBody, req.body);
  const issue = await Project.db.transaction(async (session) => {
    const project = await findProject(req.project._id, req.user, session);
    validateAssignee(fields.assignee, project);
    // Write the parent so creation and project deletion cannot both commit against the same snapshot.
    await Project.updateOne({ _id: project._id }, { $inc: { __v: 1 } }, { session });
    const [created] = await Issue.create([{
      ...fields, projectId: project._id, reportedBy: req.user._id,
    }], { session });
    return issueDetails(Issue.findById(created._id).session(session));
  });
  res.status(201).json(issue);
});

export const issueRoutes = Router();
issueRoutes.use('/:id', async (req, res, next) => {
  const issue = await Issue.findById(parse(id, req.params.id));
  if (!issue) throw new ApiError(404, 'Issue not found');
  const project = await Project.findOne({ _id: issue.projectId, ...accessibleProjects(req.user._id) });
  if (!project) throw new ApiError(404, 'Issue not found');
  req.project = project;
  req.issue = issue;
  next();
});
issueRoutes.get('/:id', async (req, res) => {
  const issue = await issueDetails(Issue.findById(req.issue._id));
  if (!issue) throw new ApiError(404, 'Issue not found');
  res.json(issue);
});
issueRoutes.patch('/:id', async (req, res) => {
  const fields = parse(issuePatch, req.body);
  const { _id, status, assignee } = req.issue;
  validateAssignee(fields.assignee === undefined ? assignee : fields.assignee, req.project);
  const match = { _id };
  if (fields.status !== undefined) {
    if (fields.status !== status && fields.status !== nextStatus[status]) {
      throw new ApiError(409, 'That status transition is not allowed');
    }
    match.status = status;
  }
  const updated = await issueDetails(Issue.findOneAndUpdate(match, fields, {
    returnDocument: 'after', runValidators: true,
  }));
  if (!updated) {
    if (await Issue.exists({ _id })) throw new ApiError(409, 'Issue status changed. Refresh and try again.');
    throw new ApiError(404, 'Issue not found');
  }
  res.json(updated);
});
issueRoutes.delete('/:id', async (req, res) => {
  if (!isOwner(req.project, req.user) && !req.issue.reportedBy.equals(req.user._id)) {
    throw new ApiError(403, 'Only the project owner or issue reporter can delete this issue');
  }
  const { deletedCount } = await Issue.deleteOne({ _id: req.issue._id });
  if (!deletedCount) throw new ApiError(404, 'Issue not found');
  res.status(204).end();
});

export async function myIssues(req, res) {
  const projects = await Project.find(accessibleProjects(req.user._id)).distinct('_id');
  const issues = await issueDetails(Issue.find({ assignee: req.user._id, projectId: { $in: projects } })
    .sort({ createdAt: -1, _id: -1 })).populate('projectId', 'name');
  res.json(issues.filter((issue) => issue.projectId));
}
