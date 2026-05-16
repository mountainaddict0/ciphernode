const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");

const PORT = Number(process.env.CIPHERNODE_PORT || 8787);
const ROOT = __dirname;
const WEB_DIR = path.join(ROOT, "web");

const clientsByUid = new Map();
const offlineQueues = new Map();

function contentTypeFor(filePath) {
  if (filePath.endsWith(".html")) return "text/html; charset=utf-8";
  if (filePath.endsWith(".css")) return "text/css; charset=utf-8";
  if (filePath.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (filePath.endsWith(".json")) return "application/json; charset=utf-8";
  if (filePath.endsWith(".svg")) return "image/svg+xml";
  return "application/octet-stream";
}

function safeJoin(base, target) {
  const targetPath = path.normalize(path.join(base, target));
  if (!targetPath.startsWith(base)) {
    return null;
  }
  return targetPath;
}

function serveStatic(request, response) {
  const requestUrl = new URL(request.url, `http://${request.headers.host}`);
  const pathname = requestUrl.pathname === "/" ? "/index.html" : requestUrl.pathname;
  const filePath = safeJoin(WEB_DIR, pathname);

  if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
    return;
  }

  response.writeHead(200, {
    "Content-Type": contentTypeFor(filePath),
    "Cache-Control": "no-store"
  });
  fs.createReadStream(filePath).pipe(response);
}

function registerClient(uid, socket) {
  const previous = clientsByUid.get(uid);
  if (previous && previous !== socket) {
    try {
      previous.close(1000, "Replaced by a new session");
    } catch {
      // Ignore close failures.
    }
  }

  clientsByUid.set(uid, socket);
  const queued = offlineQueues.get(uid) || [];
  while (queued.length) {
    socket.send(JSON.stringify(queued.shift()));
  }
  offlineQueues.delete(uid);
      }

function routePacket(packet, senderSocket) {
}
async function routePacket(packet, senderSocket) {
  const envelope = {
    ...packet,
    fromUid: senderSocket.uid,
    deliveredAt: Date.now()
  };

  const recipientSocket = clientsByUid.get(packet.recipientUid);
  if (recipientSocket && recipientSocket.readyState === 1) {
    recipientSocket.send(JSON.stringify(envelope));
  } else {
    const queued = offlineQueues.get(packet.recipientUid) || [];
    queued.push(envelope);
    offlineQueues.set(packet.recipientUid, queued);

    if (firestoreEnabled && firebaseAdapter) {
      try {
        await firebaseAdapter.saveQueuedMessage(packet.recipientUid, envelope);
      } catch (e) {
        console.log('Failed to persist queued message', e.message || e);
      }
    }
  }

  senderSocket.send(JSON.stringify({
    type: "delivery-status",
    messageId: packet.id,
    recipientUid: packet.recipientUid,
    status: recipientSocket && recipientSocket.readyState === 1 ? "delivered" : "queued"
  }));
}

const server = http.createServer(serveStatic);
const wss = new WebSocketServer({ server, path: "/ciphernode" });

wss.on("connection", (socket) => {
  socket.uid = null;

  socket.on("message", (buffer) => {
    let packet;
    try {
      packet = JSON.parse(buffer.toString());
    } catch {
      socket.send(JSON.stringify({ type: "error", message: "Invalid JSON packet" }));
      return;
    }

    if (packet.type === "hello") {
      if (!packet.uid) {
        socket.send(JSON.stringify({ type: "error", message: "UID is required" }));
        return;
      }
      registerClient(packet.uid, socket);
      return;
    }

    if (!socket.uid) {
      socket.send(JSON.stringify({ type: "error", message: "Authenticate first with hello" }));
      return;
    }

    if ((packet.type === "text" || packet.type === "file") && packet.recipientUid) {
      routePacket(packet, socket);
      return;
    }

    if (packet.type === "ping") {
      socket.send(JSON.stringify({ type: "pong", ts: Date.now() }));
      return;
    }

    socket.send(JSON.stringify({ type: "error", message: "Unsupported packet" }));
  });

  socket.on("close", () => {
    if (socket.uid && clientsByUid.get(socket.uid) === socket) {
      clientsByUid.delete(socket.uid);
    }
  });
});

server.listen(PORT, () => {
  console.log(`CipherNode relay listening on http://127.0.0.1:${PORT}`);
  console.log(`WebSocket endpoint: ws://127.0.0.1:${PORT}/ciphernode`);
});