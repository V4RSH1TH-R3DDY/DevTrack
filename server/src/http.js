import { z } from 'zod';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const id = z.string().regex(/^[a-f0-9]{24}$/i, 'Expected a valid ID').toLowerCase();
export const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
export const text = (max) => z.string().trim().max(max);
export const requiredText = (max) => text(max).min(1);
export const patchOf = (schema) => schema.partial().refine(
  (value) => Object.keys(value).length > 0, 'Provide at least one field',
);

export function parse(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const { path, message } = result.error.issues[0];
    throw new ApiError(400, path.length ? `${path.join('.')}: ${message}` : message);
  }
  return result.data;
}

export function handleError(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error instanceof ApiError) return res.status(error.status).json({ error: error.message });
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request body is too large' });
  console.error(error);
  res.status(500).json({ error: 'An unexpected server error occurred' });
}
