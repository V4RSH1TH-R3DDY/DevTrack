import axios from 'axios';

export const api = axios.create({ baseURL: '/api', timeout: 10000 });

export function errorMessage(error) {
  return error.response?.data?.error ?? 'Could not reach DevTrack. Please try again.';
}

export const statuses = ['OPEN', 'IN_PROGRESS', 'RESOLVED'];
export const priorities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
export const types = ['BUG', 'FEATURE', 'TASK'];
export const labels = {
  OPEN: 'Open', IN_PROGRESS: 'In Progress', RESOLVED: 'Resolved',
  LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High', CRITICAL: 'Critical',
  BUG: 'Bug', FEATURE: 'Feature', TASK: 'Task',
};
export const statusActions = {
  OPEN: { status: 'IN_PROGRESS', label: 'Start progress' },
  IN_PROGRESS: { status: 'RESOLVED', label: 'Resolve issue' },
  RESOLVED: { status: 'OPEN', label: 'Reopen issue' },
};
