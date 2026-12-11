import { io } from "socket.io-client";

export const API_URL =
  import.meta.env.VITE_API_URL ?? "http://localhost:3000";

export const socket = io(API_URL, {
  autoConnect: true,
  withCredentials: true,
  transports: ["websocket", "polling"],
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
});