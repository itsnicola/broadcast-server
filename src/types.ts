export type BroadcastMessage = {
  message: string;
  timestamp: string;
  type: "chat" | "system";
  username?: string;
};

export type ClientChatMessage = {
  message: string;
  timestamp: string;
  type: "chat";
};

export const parseBroadcastMessage = (input: string): BroadcastMessage | null => {
  try {
    const parsed = JSON.parse(input) as Partial<BroadcastMessage>;

    if (
      typeof parsed.message !== "string" ||
      typeof parsed.timestamp !== "string" ||
      (parsed.type !== "chat" && parsed.type !== "system")
    ) {
      return null;
    }

    if (parsed.type === "chat" && typeof parsed.username !== "string") {
      return null;
    }

    return {
      message: parsed.message,
      timestamp: parsed.timestamp,
      type: parsed.type,
      username: parsed.username
    };
  } catch {
    return null;
  }
};

export const parseClientChatMessage = (input: string): ClientChatMessage | null => {
  try {
    const parsed = JSON.parse(input) as Partial<ClientChatMessage>;

    if (
      typeof parsed.message !== "string" ||
      typeof parsed.timestamp !== "string" ||
      parsed.type !== "chat"
    ) {
      return null;
    }

    return {
      message: parsed.message,
      timestamp: parsed.timestamp,
      type: "chat"
    };
  } catch {
    return null;
  }
};
