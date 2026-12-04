import axios from "axios";

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8080/api/v1";
  // import.meta.env.VITE_API_BASE_URL || "https://registration.buniyaadhry.com/api/v1";;

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  timeout: 120000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("accessToken");
  const skipAuth = config.skipAuth === true;
  delete config.skipAuth;
  if (skipAuth) config.withCredentials = false;
  if (token && !skipAuth) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const unwrap = (response) => response?.data?.data ?? response?.data;
