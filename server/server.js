import mongoose from 'mongoose';
import { createApp } from './src/app.js';
import { readConfig } from './src/config.js';
import { connectDatabase } from './src/models.js';

try {
  const config = readConfig();
  await connectDatabase(config.mongoUri);
  const server = createApp(config).listen(config.port, config.host, () => {
    console.log(`DevTrack API listening on ${config.host}:${config.port}`);
  });
  async function shutdown() {
    server.close(async () => {
      await mongoose.disconnect();
    });
  }
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  server.once('error', async (error) => {
    console.error(`Could not start DevTrack: ${error.message}`);
    await mongoose.disconnect();
    process.exitCode = 1;
  });
} catch (error) {
  console.error(`Could not start DevTrack: ${error.message}`);
  await mongoose.disconnect();
  process.exitCode = 1;
}
