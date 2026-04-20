import { WebSocketServer, type WebSocket } from "ws";

import { parseClientChatMessage, type BroadcastMessage } from "./types.js";

export type BroadcastServerHandle = {
  server: WebSocketServer;
  stop: () => void;
};

const MESSAGE_HISTORY_LIMIT = 20;

export const startServer = (port: number): BroadcastServerHandle => {
  const server = new WebSocketServer({ port });
  const clients = new Set<WebSocket>();
  const messageHistory: BroadcastMessage[] = [];
  let shuttingDown = false;

  const sendMessage = (message: BroadcastMessage, recipients: Iterable<WebSocket>) => {
    const outgoing = JSON.stringify(message);

    for (const client of recipients) {
      if (client.readyState === client.OPEN) {
        client.send(outgoing);
      }
    }
  };

  const rememberMessage = (message: BroadcastMessage) => {
    messageHistory.push(message);

    if (messageHistory.length > MESSAGE_HISTORY_LIMIT) {
      messageHistory.shift();
    }
  };

  const broadcast = (message: BroadcastMessage) => {
    sendMessage(message, clients);
    rememberMessage(message);
  };

  const systemMessage = (message: string): BroadcastMessage => ({
    message,
    timestamp: new Date().toISOString(),
    type: "system"
  });

  server.on("connection", (socket, request) => {
    clients.add(socket);
    const remoteAddress = request.socket.remoteAddress ?? "unknown";
    const requestUrl = new URL(request.url ?? "/", "ws://localhost");
    const username = requestUrl.searchParams.get("username")?.trim() || remoteAddress;

    console.log(`client connected: ${username} (${clients.size} total)`);

    for (const message of messageHistory) {
      sendMessage(message, [socket]);
    }

    broadcast(systemMessage(`${username} joined the server`));

    socket.on("message", (data, isBinary) => {
      if (isBinary) {
        console.warn("ignoring binary message");
        return;
      }

      const rawMessage = data.toString();
      const parsed = parseClientChatMessage(rawMessage);

      if (!parsed) {
        console.warn("ignoring invalid message payload");
        return;
      }

      broadcast({
        ...parsed,
        username
      });
    });

    socket.on("close", (_, reason) => {
      clients.delete(socket);

      if (!shuttingDown) {
        const description = reason.toString() || "no reason provided";
        console.log(`client disconnected (${clients.size} remaining): ${description}`);
        broadcast(systemMessage(`${username} left the server`));
      }
    });

    socket.on("error", (error) => {
      if (!shuttingDown) {
        console.error(`client socket error: ${error.message}`);
      }
    });
  });

  server.on("listening", () => {
    const address = server.address();

    if (address && typeof address !== "string") {
      console.log(`broadcast server listening on ws://localhost:${address.port}`);
      return;
    }

    console.log(`broadcast server listening on ws://localhost:${port}`);
  });

  server.on("close", () => {
    console.log("broadcast server stopped");
    process.off("SIGINT", shutdown);
    process.off("SIGTERM", shutdown);
  });

  server.on("error", (error) => {
    if (!shuttingDown) {
      console.error(`server error: ${error.message}`);
    }
  });

  const shutdown = () => {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    console.log("\nshutting down server");

    for (const client of clients) {
      client.close(1001, "server shutting down");
    }

    server.close((error) => {
      if (error) {
        console.error(`server close error: ${error.message}`);
      }
    });
  };

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);

  return {
    server,
    stop: shutdown
  };
};
