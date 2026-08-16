// 소켓 타입은 @fastify/websocket(ws) 구현체에 의존하지 않도록 최소 인터페이스로만 정의한다.
interface DashboardSocket {
  readyState: number;
  send: (data: string) => void;
  on: (event: "close", cb: () => void) => void;
}

const OPEN_STATE = 1;
const clients = new Set<DashboardSocket>();

export function registerDashboardClient(socket: DashboardSocket) {
  clients.add(socket);
  socket.on("close", () => clients.delete(socket));
}

export function broadcastDashboardEvent(type: string, payload: unknown) {
  const message = JSON.stringify({ type, payload, at: new Date().toISOString() });
  for (const client of clients) {
    if (client.readyState === OPEN_STATE) {
      client.send(message);
    }
  }
}
