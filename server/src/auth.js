import { Router } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { User } from './models.js';
import { ApiError, email, id, parse, requiredText } from './http.js';

const cookieName = 'devtrack_session';
const sessionSeconds = 60 * 60;
const password = z.string().min(1).refine((value) => Buffer.byteLength(value) <= 72, 'Use at most 72 bytes');
const loginBody = z.strictObject({ email, password });
const registerBody = loginBody.extend({ name: requiredText(80), password: password.min(8) });
const dummyHash = await bcrypt.hash('devtrack-invalid-login', 12);

function publicUser({ _id, name, email }) {
  return { _id, name, email };
}

export function createAuth(config) {
  const router = Router();
  const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: config.secureCookies, path: '/' };
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many attempts. Try again later.' },
  });

  function signIn(res, user, status = 200) {
    const token = jwt.sign({}, config.jwtSecret, {
      subject: String(user._id),
      algorithm: 'HS256',
      expiresIn: sessionSeconds,
    });
    res.cookie(cookieName, token, { ...cookieOptions, maxAge: sessionSeconds * 1000 });
    res.status(status).json(publicUser(user));
  }

  async function authenticate(req, res, next) {
    let userId;
    try {
      const payload = jwt.verify(req.cookies[cookieName], config.jwtSecret, { algorithms: ['HS256'] });
      userId = id.parse(payload.sub);
    } catch {
      throw new ApiError(401, 'Sign in to continue');
    }
    const user = await User.findById(userId);
    if (!user) throw new ApiError(401, 'Sign in to continue');
    req.user = user;
    next();
  }

  router.post('/register', limiter, async (req, res) => {
    const { name, email, password } = parse(registerBody, req.body);
    const passwordHash = await bcrypt.hash(password, 12);
    let user;
    try {
      user = await User.create({ name, email, passwordHash });
    } catch (error) {
      if (error.code === 11000 && error.keyPattern?.email) throw new ApiError(409, 'Email is already registered');
      throw error;
    }
    signIn(res, user, 201);
  });

  router.post('/login', limiter, async (req, res) => {
    const { email, password } = parse(loginBody, req.body);
    const user = await User.findOne({ email }).select('+passwordHash');
    const valid = await bcrypt.compare(password, user?.passwordHash ?? dummyHash);
    if (!user || !valid) throw new ApiError(401, 'Invalid email or password');
    signIn(res, user);
  });

  router.post('/logout', (req, res) => {
    res.clearCookie(cookieName, cookieOptions).status(204).end();
  });
  router.get('/me', authenticate, (req, res) => res.json(publicUser(req.user)));

  return { router, authenticate };
}
