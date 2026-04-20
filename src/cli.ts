#!/usr/bin/env node

import { Command } from "commander";

import { startClient } from "./client.js";
import { startServer } from "./server.js";

const DEFAULT_PORT = 8080;
const DEFAULT_USERNAME = "anonymous";

const program = new Command();

program
  .name("broadcast-server")
  .description("Start a broadcast server or connect to it as a client")
  .version("0.1.0");

program
  .command("start")
  .description("Start the broadcast server")
  .option("-p, --port <port>", "Port to listen on", `${DEFAULT_PORT}`)
  .action((options: { port: string }) => {
    const port = Number.parseInt(options.port, 10);

    if (Number.isNaN(port) || port <= 0) {
      console.error("port must be a positive integer");
      process.exitCode = 1;
      return;
    }

    startServer(port);
  });

program
  .command("connect")
  .description("Connect to a broadcast server")
  .option("-u, --url <url>", "WebSocket server URL", `ws://localhost:${DEFAULT_PORT}`)
  .option("-n, --name <name>", "Display name", DEFAULT_USERNAME)
  .action((options: { url: string; name: string }) => {
    startClient(options.url, options.name);
  });

program.parse();
