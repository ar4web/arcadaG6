// Stops a test run from starting its own server on a port that another server already holds.
// Without this, the run quietly tests against an old server and its old data.
export async function assertPortFree(port) {
  try {
    await fetch(`http://127.0.0.1:${port}/api/session`, { signal: AbortSignal.timeout(500) });
  } catch {
    return; // nothing answered: the port is free
  }
  throw new Error(`Port ${port} is already in use by another server. Stop that server (ps aux | grep server/index.mjs) and run the test again.`);
}
