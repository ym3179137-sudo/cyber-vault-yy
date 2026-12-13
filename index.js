const express = require('express');
const { createServer } = require('http');
const { createBareServer } = require('@tomphttp/bare-server-node');

const app = express();
const server = createServer(app);
const bare = createBareServer('/bare/');

// Route Bare Server requests
app.use((req, res, next) => {
    if (bare.shouldRoute(req)) {
        bare.route(req, res);
    } else {
        next();
    }
});

server.on('request', app);
server.on('upgrade', (req, socket, head) => {
    if (bare.shouldRoute(req)) {
        bare.routeUpgrade(req, socket, head);
    } else {
        socket.end();
    }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Proxy server running on port ${PORT}`);
});