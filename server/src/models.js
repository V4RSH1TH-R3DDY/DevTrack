import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const userRef = { type: Schema.Types.ObjectId, ref: 'User' };

export const types = ['BUG', 'FEATURE', 'TASK'];
export const statuses = ['OPEN', 'IN_PROGRESS', 'RESOLVED'];
export const priorities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
export const nextStatus = { OPEN: 'IN_PROGRESS', IN_PROGRESS: 'RESOLVED', RESOLVED: 'OPEN' };

export const User = model('User', new Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, lowercase: true, trim: true, unique: true },
  passwordHash: { type: String, required: true, select: false },
}, { timestamps: true }));

const projectSchema = new Schema({
  name: { type: String, required: true },
  description: { type: String, default: '' },
  owner: { ...userRef, required: true, immutable: true },
  members: { type: [userRef], required: true },
}, { timestamps: true });
projectSchema.index({ members: 1 });
projectSchema.index({ owner: 1 });
export const Project = model('Project', projectSchema);

const issueSchema = new Schema({
  projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, immutable: true },
  title: { type: String, required: true },
  description: { type: String, default: '' },
  type: { type: String, required: true, enum: types },
  status: { type: String, required: true, enum: statuses, default: 'OPEN' },
  priority: { type: String, required: true, enum: priorities },
  assignee: { ...userRef, default: null },
  reportedBy: { ...userRef, required: true, immutable: true },
}, { timestamps: true });
issueSchema.index({ projectId: 1, status: 1 });
issueSchema.index({ assignee: 1 });
export const Issue = model('Issue', issueSchema);

export async function connectDatabase(uri, options = {}) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000, ...options });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hello.setName && hello.msg !== 'isdbgrid') {
    throw new Error('MongoDB must support transactions (use a replica set or Atlas).');
  }
  await Promise.all([User.init(), Project.init(), Issue.init()]);
}
