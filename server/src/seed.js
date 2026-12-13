import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { connectDatabase, Issue, Project, User } from './models.js';

const emails = ['owner@example.test', 'member@example.test', 'visitor@example.test'];
const names = ['Morgan Owner', 'Avery Member', 'Casey Visitor'];
const projectId = new mongoose.Types.ObjectId('660000000000000000000001');
const samples = [
  ['Login API returns 500', 'The login request fails for valid credentials on the preview server.', 'BUG', 'OPEN', 'HIGH'],
  ['Add account validation', 'Show an inline error for a missing account name.', 'FEATURE', 'IN_PROGRESS', 'MEDIUM'],
  ['Update logout copy', 'Clarify the text on the session-expired screen.', 'TASK', 'RESOLVED', 'LOW'],
];

try {
  const { MONGODB_URI: uri, DEMO_PASSWORD: password, NODE_ENV: environment } = process.env;
  if (environment === 'production') throw new Error('Demo seeding is disabled in production.');
  if (!uri || !password || password.length < 8 || Buffer.byteLength(password) > 72) {
    throw new Error('Set MONGODB_URI and DEMO_PASSWORD (at least 8 characters and at most 72 bytes).');
  }
  await connectDatabase(uri, { dbName: 'devtrack_demo' });
  const passwordHash = await bcrypt.hash(password, 12);
  await Project.db.transaction(async (session) => {
    const users = [];
    for (const [i, email] of emails.entries()) {
      const user = await User.findOneAndUpdate({ email }, {
        $set: { passwordHash },
        $setOnInsert: { email, name: names[i] },
      }, { upsert: true, returnDocument: 'after', session });
      users.push(user._id);
    }
    const [owner, member] = users;
    const project = await Project.findOneAndUpdate({ _id: projectId }, {
      $setOnInsert: {
        name: 'Account Portal',
        description: 'A sample project for tracking account and authentication work.',
        owner,
        members: [owner, member],
      },
    }, { upsert: true, returnDocument: 'after', session });
    if (!project.owner.equals(owner)) throw new Error('The demo project ID is already in use.');
    for (const [i, [title, description, type, status, priority]] of samples.entries()) {
      const issueId = new mongoose.Types.ObjectId(`66000000000000000000001${i}`);
      await Issue.updateOne({ _id: issueId, projectId }, {
        $setOnInsert: { projectId, title, description, type, status, priority, reportedBy: owner, assignee: member },
      }, { upsert: true, session });
    }
  });
  console.log(`Seeded devtrack_demo. Sign in as ${emails.join(', ')} with DEMO_PASSWORD.`);
} catch (error) {
  console.error(`Could not seed DevTrack: ${error.message}`);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
