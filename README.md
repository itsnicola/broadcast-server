# Broadcast Server

A small CLI app that starts a WebSocket broadcast server or connects as a terminal client.

## Commands

```bash
npm run dev -- start --port 8080
npm run dev -- connect --url ws://localhost:8080 --name nicola
```

## Next steps

- Add tests for payload validation and server broadcast behavior.
- Improve the client UX with system messages and reconnect support.
- Publish the CLI as a package if you want a global `broadcast-server` command.
