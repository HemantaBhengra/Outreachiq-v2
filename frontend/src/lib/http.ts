import axios from "axios";
import { apiError } from "./errors";
import { session } from "./session";

export const http = axios.create({ baseURL: `${import.meta.env.VITE_API_URL}/api`, timeout: 15_000 });

http.interceptors.request.use((config) => {
  const token = session.getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

http.interceptors.response.use(undefined, (error: unknown) => {
  // The token expired or was revoked. Private routes then show the login page.
  if (apiError(error)?.code === "UNAUTHORIZED") session.setToken(null);
  return Promise.reject(error);
});
