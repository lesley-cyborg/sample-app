// app.test.js
const test = require('node:test');
const assert = require('node:assert');
const server = require('./app');
test('health returns 200', async () => {
  await new Promise(r => server.listen(0, r));
  const { port } = server.address();
  const res = await fetch(`http://localhost:${port}/health`);
  assert.strictEqual(res.status, 200);
  server.close();
});
