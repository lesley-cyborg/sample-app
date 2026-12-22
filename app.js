// app.js
const http = require('http');
// This server only exposes a static, non-sensitive health check and is used by local tests.
// nosemgrep: problem-based-packs.insecure-transport.js-node.using-http-server.using-http-server
const server = http.createServer((req, res) => {
  if (req.url === '/health') { 
    res.writeHead(200, { 'Content-Type': 'text/plain' }); 
    return res.end('ok\n'); 
  }
  res.writeHead(404); 
  res.end('Not Found\n');
});
if (require.main === module) server.listen(process.env.PORT || 3000);
module.exports = server;

//test