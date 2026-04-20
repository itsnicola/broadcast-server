import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";

import WebSocket from "ws";

import { startServer } from "./server.js";
import { parseBroadcastMessage, type BroadcastMessage } from "./types.js";

const createClient = async (url: string, username: string) => {
  const connectionUrl = new URL(url);
  connectionUrl.searchParams.set("username", username);

  const socket = new WebSocket(connectionUrl);
  await once(socket, "open");
  return socket;
};

const createClientWithFirstMessage = async (url: string, username: string) => {
  const connectionUrl = new URL(url);
  connectionUrl.searchParams.set("username", username);

  const socket = new WebSocket(connectionUrl);
  const firstMessagePromise = waitForParsedMessage(socket);
  await once(socket, "open");

  return {
    socket,
    firstMessage: await firstMessagePromise
  };
};

const createClientWithMessages = async (url: string, username: string, count: number) => {
  const connectionUrl = new URL(url);
  connectionUrl.searchParams.set("username", username);

  const socket = new WebSocket(connectionUrl);
  const messagesPromise = waitForParsedMessages(socket, count);
  await once(socket, "open");

  return {
    socket,
    messages: await messagesPromise
  };
};

const waitForMessage = async (socket: WebSocket) => {
  const [data, isBinary] = await once(socket, "message");

  assert.equal(isBinary, false);
  assert.equal(typeof data.toString, "function");

  return data.toString();
};

const waitForParsedMessage = async (socket: WebSocket): Promise<BroadcastMessage> => {
  const message = parseBroadcastMessage(await waitForMessage(socket));

  if (!message) {
    throw new Error("expected a valid broadcast message");
  }

  return message;
};

const waitForParsedMessages = async (socket: WebSocket, count: number) => {
  return await new Promise<BroadcastMessage[]>((resolve, reject) => {
    const messages: BroadcastMessage[] = [];

    const onMessage = (data: WebSocket.RawData, isBinary: boolean) => {
      if (isBinary) {
        cleanup();
        reject(new Error("expected text message"));
        return;
      }

      const message = parseBroadcastMessage(data.toString());

      if (!message) {
        cleanup();
        reject(new Error("expected a valid broadcast message"));
        return;
      }

      messages.push(message);

      if (messages.length === count) {
        cleanup();
        resolve(messages);
      }
    };

    const onError = (error: Error) => {
      cleanup();
      reject(error);
    };

    const cleanup = () => {
      socket.off("message", onMessage);
      socket.off("error", onError);
    };

    socket.on("message", onMessage);
    socket.on("error", onError);
  });
};

const getServerUrl = (server: ReturnType<typeof startServer>["server"]) => {
  const address = server.address();

  if (!address || typeof address === "string") {
    throw new Error("server did not bind to an IP port");
  }

  return `ws://127.0.0.1:${(address as AddressInfo).port}`;
};

test("server broadcasts valid messages to all connected clients", async () => {
  const { server, stop } = startServer(0);
  await once(server, "listening");
  const url = getServerUrl(server);

  const { socket: alice, firstMessage: aliceJoin } = await createClientWithFirstMessage(url, "alice");
  assert.equal(aliceJoin.type, "system");
  assert.equal(aliceJoin.message, "alice joined the server");

  const bobJoinForAlicePromise = waitForParsedMessage(alice);
  const { socket: bob, messages: bobHistoryAndJoin } = await createClientWithMessages(url, "bob", 2);
  const bobJoinForAlice = await bobJoinForAlicePromise;
  const [bobHistoryMessage, bobJoinForBob] = bobHistoryAndJoin;

  assert.equal(bobJoinForAlice.type, "system");
  assert.equal(bobJoinForAlice.message, "bob joined the server");
  assert.equal(bobHistoryMessage.type, "system");
  assert.equal(bobHistoryMessage.message, "alice joined the server");
  assert.equal(bobJoinForBob.type, "system");
  assert.equal(bobJoinForBob.message, "bob joined the server");

  const payload = JSON.stringify({
    message: "hello from the test",
    timestamp: "2026-04-20T08:30:00.000Z",
    type: "chat"
  });

  alice.send(payload);

  const [aliceReceived, bobReceived] = await Promise.all([
    waitForMessage(alice),
    waitForMessage(bob)
  ]);

  assert.deepEqual(parseBroadcastMessage(aliceReceived), {
    username: "alice",
    message: "hello from the test",
    timestamp: "2026-04-20T08:30:00.000Z",
    type: "chat"
  });
  assert.equal(bobReceived, aliceReceived);

  alice.close();
  bob.close();
  stop();
  await once(server, "close");
});

test("server ignores invalid message payloads", async () => {
  const { server, stop } = startServer(0);
  await once(server, "listening");
  const url = getServerUrl(server);

  const { socket: sender } = await createClientWithFirstMessage(url, "sender");

  const receiverJoinForSenderPromise = waitForParsedMessage(sender);
  const { socket: receiver, messages: receiverMessages } = await createClientWithMessages(url, "receiver", 2);
  await receiverJoinForSenderPromise;
  const [receiverHistoryMessage, receiverJoinMessage] = receiverMessages;

  assert.equal(receiverHistoryMessage.message, "sender joined the server");
  assert.equal(receiverJoinMessage.message, "receiver joined the server");

  let received = false;

  receiver.once("message", () => {
    received = true;
  });

  sender.send(JSON.stringify({ invalid: true }));

  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal(received, false);

  sender.close();
  receiver.close();
  stop();
  await once(server, "close");
});

test("server broadcasts leave system messages to remaining clients", async () => {
  const { server, stop } = startServer(0);
  await once(server, "listening");
  const url = getServerUrl(server);

  const { socket: alice } = await createClientWithFirstMessage(url, "alice");

  const bobJoinForAlicePromise = waitForParsedMessage(alice);
  const { socket: bob } = await createClientWithMessages(url, "bob", 2);
  await bobJoinForAlicePromise;

  const leaveMessagePromise = waitForParsedMessage(alice);
  bob.close(1000, "done");

  const leaveMessage = await leaveMessagePromise;
  assert.equal(leaveMessage.type, "system");
  assert.equal(leaveMessage.message, "bob left the server");

  alice.close();
  stop();
  await once(server, "close");
});

test("server replays recent message history to newly connected clients", async () => {
  const { server, stop } = startServer(0);
  await once(server, "listening");
  const url = getServerUrl(server);

  const { socket: alice } = await createClientWithFirstMessage(url, "alice");

  const bobJoinForAlicePromise = waitForParsedMessage(alice);
  const { socket: bob } = await createClientWithMessages(url, "bob", 2);
  await bobJoinForAlicePromise;

  const chatForAlicePromise = waitForParsedMessage(alice);
  const chatForBobPromise = waitForParsedMessage(bob);
  alice.send(
    JSON.stringify({
      message: "hello from alice",
      timestamp: "2026-04-20T09:00:00.000Z",
      type: "chat"
    })
  );
  await chatForAlicePromise;
  await chatForBobPromise;

  const { socket: carol, messages: carolMessages } = await createClientWithMessages(url, "carol", 4);

  assert.deepEqual(carolMessages.map((message) => message.message), [
    "alice joined the server",
    "bob joined the server",
    "hello from alice",
    "carol joined the server"
  ]);
  assert.deepEqual(carolMessages.map((message) => message.type), [
    "system",
    "system",
    "chat",
    "system"
  ]);
  assert.equal(carolMessages[2]?.username, "alice");

  alice.close();
  bob.close();
  carol.close();
  stop();
  await once(server, "close");
});
