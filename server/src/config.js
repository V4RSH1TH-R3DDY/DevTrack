export function readConfig(env = process.env) {
  const { MONGODB_URI: mongoUri, JWT_SECRET: jwtSecret, APP_ORIGIN: origin } = env;
  const port = Number(env.PORT ?? 5000);
  if (!mongoUri || !/^mongodb(?:\+srv)?:\/\//.test(mongoUri)) {
    throw new Error('Set MONGODB_URI to a MongoDB connection string.');
  }
  if (!jwtSecret || Buffer.byteLength(jwtSecret) < 32) {
    throw new Error('Set JWT_SECRET to at least 32 bytes.');
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be between 1 and 65535.');
  }
  const appOrigin = URL.parse(origin ?? '');
  if (!appOrigin || !['http:', 'https:'].includes(appOrigin.protocol) || appOrigin.origin !== origin) {
    throw new Error('Set APP_ORIGIN to the browser origin without a trailing slash.');
  }
  if (env.NODE_ENV === 'production' && appOrigin.protocol !== 'https:') {
    throw new Error('APP_ORIGIN must use HTTPS in production.');
  }
  return {
    mongoUri, jwtSecret, port, origin,
    host: env.HOST || (env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1'),
    secureCookies: appOrigin.protocol === 'https:',
  };
}
