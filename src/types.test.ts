import test from "node:test";
import assert from "node:assert/strict";

import { parseBroadcastMessage, parseClientChatMessage } from "./types.js";

test("parseBroadcastMessage returns a message for valid payloads", () => {
  const input = JSON.stringify({
    username: "alice",
    message: "hello",
    timestamp: "2026-04-20T08:00:00.000Z",
    type: "chat"
  });

  assert.deepEqual(parseBroadcastMessage(input), {
    username: "alice",
    message: "hello",
    timestamp: "2026-04-20T08:00:00.000Z",
    type: "chat"
  });
});

test("parseBroadcastMessage returns a message for valid system payloads", () => {
  const input = JSON.stringify({
    message: "alice joined the server",
    timestamp: "2026-04-20T08:00:00.000Z",
    type: "system"
  });

  assert.deepEqual(parseBroadcastMessage(input), {
    message: "alice joined the server",
    timestamp: "2026-04-20T08:00:00.000Z",
    type: "system",
    username: undefined
  });
});

test("parseBroadcastMessage returns null for invalid json", () => {
  assert.equal(parseBroadcastMessage("{"), null);
});

test("parseBroadcastMessage returns null when required fields are missing", () => {
  const input = JSON.stringify({
    username: "alice",
    timestamp: "2026-04-20T08:00:00.000Z",
    type: "chat"
  });

  assert.equal(parseBroadcastMessage(input), null);
});

test("parseClientChatMessage returns a message for valid client chat payloads", () => {
  const input = JSON.stringify({
    message: "hello",
    timestamp: "2026-04-20T08:00:00.000Z",
    type: "chat"
  });

  assert.deepEqual(parseClientChatMessage(input), {
    message: "hello",
    timestamp: "2026-04-20T08:00:00.000Z",
    type: "chat"
  });
});

test("parseClientChatMessage ignores usernames from client payloads", () => {
  const input = JSON.stringify({
    username: "mallory",
    message: "hello",
    timestamp: "2026-04-20T08:00:00.000Z",
    type: "chat"
  });

  assert.deepEqual(parseClientChatMessage(input), {
    message: "hello",
    timestamp: "2026-04-20T08:00:00.000Z",
    type: "chat"
  });
});
