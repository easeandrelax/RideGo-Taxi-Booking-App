
import AsyncStorage from "@react-native-async-storage/async-storage";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL!;
const TOKEN_KEY = "ridego_token";
async function getToken(): Promise<string | null> {
  return AsyncStorage.getItem(TOKEN_KEY);
}

export async function setToken(t: string | null) {
  if (t) await AsyncStorage.setItem(TOKEN_KEY, t);
  else await AsyncStorage.removeItem(TOKEN_KEY);
}

async function req(method: string, path: string, body?: any, auth = true) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (auth) {
    const t = await getToken();
    if (t) headers["Authorization"] = `Bearer ${t}`;
  }
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const msg = (data && data.detail) || `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return data;
}

export const api = {
  requestOtp: (email: string) => req("POST", "/auth/request-otp", { email }, false),

  verifyOtp: (
    email: string,
    otp: string,
    name?: string,
    role?: "passenger" | "driver"
  ) =>
    req("POST", "/auth/verify-otp", {
      email,
      otp,
      name,
      role,
    }, false),

  register: (
    name: string,
    email: string,
    phone: string,
    password: string,
    role: "passenger" | "driver"
  ) =>
    req("POST", "/auth/register", {
      name,
      email,
      phone,
      password,
      role,
    }, false),

  login: (email: string, password: string) =>
    req("POST", "/auth/login", { email, password }, false),

  me: () => req("GET", "/auth/me"),
  updateMe: (b: any) => req("PATCH", "/auth/me", b),

  seedDrivers: () => req("POST", "/drivers/seed", {}, false),

  driversNearby: (lat: number, lng: number) =>
    req("GET", `/drivers/nearby?lat=${lat}&lng=${lng}`),

  driverOnline: (lat: number, lng: number) =>
    req("POST", "/drivers/online", { lat, lng }),

  driverOffline: () => req("POST", "/drivers/offline"),

  driverLocation: (lat: number, lng: number) =>
    req("POST", "/drivers/location", { lat, lng }),

  driverEarnings: () => req("GET", "/drivers/earnings"),
  driverPending: () => req("GET", "/rides/driver/pending"),

  mapsSearch: (q: string) =>
    req("GET", `/maps/search?q=${encodeURIComponent(q)}`, undefined, false),

  mapsReverse: (lat: number, lng: number) =>
    req("GET", `/maps/reverse?lat=${lat}&lng=${lng}`, undefined, false),

  categories: () => req("GET", "/rides/categories", undefined, false),

  estimate: (b: any) => req("POST", "/rides/estimate", b),

  book: (b: any) => req("POST", "/rides/book", b),

  ride: (id: string) => req("GET", `/rides/${id}`),

  rides: () => req("GET", "/rides/history/me"),

  acceptRide: (id: string) =>
    req("POST", `/rides/${id}/accept`, {}),

  arriveRide: (id: string) =>
    req("POST", `/rides/${id}/arrive`, {}),

  startRide: (id: string) =>
    req("POST", `/rides/${id}/start`, {}),

  completeRide: (id: string) =>
    req("POST", `/rides/${id}/complete`, {}),

  cancelRide: (id: string) =>
    req("POST", `/rides/${id}/cancel`, {}),

  rateRide: (id: string, rating: number) =>
    req("POST", `/rides/${id}/rate`, { rating }),

  sos: (lat: number, lng: number, ride_id?: string) =>
    req("POST", "/sos/trigger", {
      lat,
      lng,
      ride_id,
    }),

  wallet: () => req("GET", "/wallet/balance"),

  walletTopup: (amount: number) =>
    req("POST", "/wallet/topup", { amount }),

  createOrder: (ride_id: string, amount: number) =>
    req("POST", "/payments/create-order", {
      ride_id,
      amount,
    }),

  registerPush: (token: string, platform: string) =>
    req("POST", "/push/register-token", {
      token,
      platform,
    }),
};

export { getToken };