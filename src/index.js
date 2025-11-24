
export default {
  async fetch(request, env, ctx) {

  	try {
	    const url = new URL(request.url)
	    switch (url.pathname) {
	      case '/':
          return env.ASSETS.fetch(request);
        case '/ws':
          return handleWebSocket(request, env, ctx);
	      default:
	        return new Response("Not found", { status: 404 });
	    }
	  } catch (err) {
	    return new Response(err.toString())
	  }

  },
};

// Durable Object class for managing sessions and broadcasting
export class ChatRoom {
  constructor(state, env) {
    this.state = state;
    this.sessions = new Map(); // sessionId -> WebSocket
  }

  async fetch(request) {
    const upgradeHeader = request.headers.get('Upgrade');
    if (!upgradeHeader || upgradeHeader !== 'websocket') {
      return new Response('Expected Upgrade: websocket', { status: 426 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    server.accept();

    const sessionId = crypto.randomUUID();
    this.sessions.set(sessionId, server);

    server.addEventListener('message', (event) => {
      const message = event.data;
      // Broadcast to all other sessions
      for (const [id, ws] of this.sessions) {
        if (id !== sessionId && ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(message);
          } catch (err) {
            console.error('Broadcast error:', err);
          }
        }
      }
    });

    server.addEventListener('close', () => {
      console.log("close");
      this.sessions.delete(sessionId);
    });

    server.addEventListener('error', (err) => {
      console.error('WebSocket error:', err);
      this.sessions.delete(sessionId);
    });

    return new Response(null, {
      status: 101,
      webSocket: client,
    });
  }
}

async function handleWebSocket(request, env, ctx) {
  const id = env.CHAT_ROOM.idFromName('global'); // Single shared room
  const room = env.CHAT_ROOM.get(id);
  return room.fetch(request);
}
