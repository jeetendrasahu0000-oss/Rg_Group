import { io } from "socket.io-client";
import { API_BASE_URL } from "./api";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || API_BASE_URL;

let socketInstance = null;

export const getSocket = () => {
  const token = localStorage.getItem("rg_token") || localStorage.getItem("token");

  if (!socketInstance) {
    socketInstance = io(SOCKET_URL, {
      auth: token ? { token } : {},
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1200,
    });
  } else {
    socketInstance.auth = token ? { token } : {};
  }

  return socketInstance;
};

export const disconnectSocket = () => {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
};
