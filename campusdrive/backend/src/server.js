import { getEnvConfig, validateRequiredEnv } from './config/env.js';
import { createApp } from './app.js';

validateRequiredEnv();

const { port } = getEnvConfig();
const app = createApp();

app.listen(port, () => {
  console.log(`CampusDrive backend server running on port ${port}`);
});
