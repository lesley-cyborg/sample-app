// app.js
const http = require('http');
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