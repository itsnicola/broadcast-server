import readline from "node:readline";

import WebSocket from "ws";

import { parseBroadcastMessage, type BroadcastMessage, type ClientChatMessage } from "./types.js";

const formatMessage = ({ username, message, timestamp, type }: BroadcastMessage) => {
  const time = new Date(timestamp).toLocaleTimeString();

  if (type === "system") {
    return `[${time}] [system] ${message}`;
  }

  return `[${time}] ${username}: ${message}`;
};

export const startClient = (url: string, username: string) => {
  const connectionUrl = new URL(url);
  connectionUrl.searchParams.set("username", username);

  const socket = new WebSocket(connectionUrl);
  let connected = false;
  let closing = false;

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: "> "
  });

  const closeClient = () => {
    if (closing) {
      return;
    }

    closing = true;
    rl.close();

    if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
      socket.close(1000, "client shutting down");
    }
  };

  socket.on("open", () => {
    connected = true;
    console.log(`connected to ${url} as ${username}`);
    console.log("type a message and press enter");
    rl.prompt();
  });

  socket.on("message", (data, isBinary) => {
    if (isBinary) {
      return;
    }

    const message = parseBroadcastMessage(data.toString());

    if (!message) {
      console.warn("received invalid broadcast payload");
      return;
    }

    readline.clearLine(process.stdout, 0);
    readline.cursorTo(process.stdout, 0);
    console.log(formatMessage(message));
    rl.prompt(true);
  });

  socket.on("close", (code, reason) => {
    connected = false;
    const description = reason.toString() || "no reason provided";

    if (!closing || code !== 1000) {
      console.log(`disconnected (${code}): ${description}`);
    }

    closing = true;
    rl.close();
    process.off("SIGINT", closeClient);
    process.off("SIGTERM", closeClient);
  });

  socket.on("error", (error) => {
    if (!closing) {
      console.error(`connection error: ${error.message}`);
    }
  });

  rl.on("line", (line) => {
    const message = line.trim();

    if (!message) {
      rl.prompt();
      return;
    }

    if (!connected || socket.readyState !== WebSocket.OPEN) {
      console.error("not connected");
      rl.prompt();
      return;
    }

    const payload: ClientChatMessage = {
      type: "chat",
      message,
      timestamp: new Date().toISOString()
    };

    socket.send(JSON.stringify(payload));
    rl.prompt();
  });

  rl.on("close", () => {
    if (closing && connected) {
      console.log("closing client");
    }
  });

  process.once("SIGINT", closeClient);
  process.once("SIGTERM", closeClient);
};
