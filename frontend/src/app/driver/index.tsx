import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, Pressable, ActivityIndicator, Modal } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { colors, spacing, radius, shadow } from "../../theme";
import { LeafletMap } from "../../LeafletMap";
import { api } from "../../api";
import { useAuth } from "../../auth";

const DEFAULT = { lat: 12.9716, lng: 77.5946 };

export default function DriverHome() {
  const { user, refresh } = useAuth();
  const router = useRouter();
  const [online, setOnline] = useState(!!user?.online);
  const [earnings, setEarnings] = useState<any>(null);
  const [pending, setPending] = useState<any[]>([]);
  const [activeRide, setActiveRide] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const loadEarnings = async () => {
    try {
      setEarnings(await api.driverEarnings());
    } catch {}
  };

  useEffect(() => {
    loadEarnings();
  }, []);

  // Poll pending requests when online
  useEffect(() => {
    if (!online) return;

    let alive = true;

    const tick = async () => {
      try {
        const list = await api.driverPending();
        if (!alive) return;

        if (list.length) setPending(list);

        // Check active ride
        const rides = await api.rides();
        const active = rides.find((r: any) =>
          ["accepted", "arrived", "in_progress"].includes(r.status)
        );

        setActiveRide(active || null);
      } catch {}
    };

    tick();

    const t = setInterval(tick, 3000);

    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [online]);

  const toggleOnline = async () => {
    setBusy(true);

    try {
      if (online) {
        await api.driverOffline();
        setOnline(false);
      } else {
        await api.driverOnline(
          user?.current_lat || DEFAULT.lat,
          user?.current_lng || DEFAULT.lng
        );
        setOnline(true);
      }

      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const accept = async (r: any) => {
    try {
      await api.acceptRide(r.id);
      setPending([]);
      router.push({
        pathname: "/passenger/ride",
        params: { id: r.id },
      });
    } catch {}
  };

  const decline = async (r: any) => {
    try {
      await api.cancelRide(r.id);
      setPending([]);
    } catch {}
  };

return (
  <View style={{ flex: 1, backgroundColor: "#09090B" }} testID="driver-home">
    {online ? (
      <View style={{ flex: 1 }}>
        <LeafletMap
          center={{
            lat: user?.current_lat || DEFAULT.lat,
            lng: user?.current_lng || DEFAULT.lng,
          }}
          zoom={14}
          markers={[
            {
              id: "me",
              lat: user?.current_lat || DEFAULT.lat,
              lng: user?.current_lng || DEFAULT.lng,
              color: "self",
              emoji: "•",
            },
          ]}
        />

        <SafeAreaView edges={["top"]} style={s.topPulse}>
          <View style={[s.statusCap, shadow.floating]}>
            <View style={s.pulse} />
            <Text style={s.statusTxt}>Searching for rides…</Text>
          </View>
        </SafeAreaView>
      </View>
    ) : (
      <SafeAreaView style={{ flex: 1 }} edges={["top"]}>
        <View style={{ padding: spacing.xl, gap: spacing.lg, flex: 1 }}>
          <Text style={s.hi}>
            Hello, {user?.name?.split(" ")[0]}
          </Text>

          <Text style={s.earnLbl}>Today's earnings</Text>

          <Text style={s.earnVal} testID="earnings-today">
            ₹{earnings?.today?.toFixed(0) ?? "0"}
          </Text>

          <View style={s.statsRow}>
            <View style={s.statCard}>
              <Text style={s.statN}>
                {earnings?.trip_count_today ?? 0}
              </Text>
              <Text style={s.statL}>Trips</Text>
            </View>

            <View style={s.statCard}>
              <Text style={s.statN}>
                {(earnings?.rating ?? 5).toFixed(1)}
              </Text>
              <Text style={s.statL}>Rating</Text>
            </View>

            <View style={s.statCard}>
              <Text style={s.statN}>
                ₹{earnings?.week?.toFixed(0) ?? "0"}
              </Text>
              <Text style={s.statL}>Week</Text>
            </View>
          </View>

          <View style={{ flex: 1 }} />
        </View>
      </SafeAreaView>
    )}

    <View style={s.toggleWrap}>
      <Pressable
        testID="go-online-btn"
        onPress={toggleOnline}
        disabled={busy}
        style={[
          s.toggle,
          online ? s.toggleOnline : s.toggleOffline,
          busy && { opacity: 0.7 },
        ]}
      >
        {busy ? (
          <ActivityIndicator
            color={online ? colors.onError : colors.onBrandSecondary}
          />
        ) : (
          <Text
            style={[
              s.toggleTxt,
              {
                color: online
                  ? colors.onError
                  : colors.onBrandSecondary,
              },
            ]}
          >
            {online ? "GO OFFLINE" : "GO ONLINE"}
          </Text>
        )}
      </Pressable>
    </View>

    {/* Incoming request modal */}
    <Modal
      transparent
      visible={online && pending.length > 0 && !activeRide}
      animationType="slide"
    >
      <View style={s.modalBg}>
        <View style={s.requestCard} testID="ride-request-modal">
          <Text style={s.reqTitle}>New ride request</Text>

          <Text style={s.reqAmt}>
            ₹{pending[0]?.fare}
          </Text>

          <View style={s.reqRow}>
            <Ionicons
              name="location"
              size={16}
              color={colors.success}
            />
            <Text style={s.reqAddr} numberOfLines={2}>
              {pending[0]?.pickup_address}
            </Text>
          </View>

          <View style={s.reqRow}>
            <Ionicons
              name="flag"
              size={16}
              color={colors.error}
            />
            <Text style={s.reqAddr} numberOfLines={2}>
              {pending[0]?.drop_address}
            </Text>
          </View>

          <View style={s.reqMetaRow}>
            <Text style={s.reqMeta}>
              {pending[0]?.distance_km} km
            </Text>
            <Text style={s.reqMeta}>·</Text>
            <Text style={s.reqMeta}>
              {pending[0]?.duration_min} min
            </Text>
          </View>

          <Pressable
            testID="accept-ride-btn"
            style={s.accept}
            onPress={() => accept(pending[0])}
          >
            <Text style={s.acceptTxt}>ACCEPT</Text>
          </Pressable>

          <Pressable
            testID="decline-ride-btn"
            onPress={() => decline(pending[0])}
          >
            <Text style={s.decline}>Decline</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  </View>
);
}
const s = StyleSheet.create({
  hi: {
    color: "#fff",
    fontSize: 24,
    fontWeight: "700",
  },

  earnLbl: {
    color: "#A1A1AA",
    fontWeight: "600",
  },

  earnVal: {
    color: colors.brand,
    fontSize: 64,
    fontWeight: "900",
    letterSpacing: -1,
  },

  statsRow: {
    flexDirection: "row",
    gap: spacing.md,
    marginTop: spacing.lg,
  },

  statCard: {
    flex: 1,
    backgroundColor: "#18181B",
    padding: spacing.md,
    borderRadius: radius.md,
  },

  statN: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "800",
  },

  statL: {
    color: "#71717A",
    fontSize: 12,
    marginTop: 2,
  },

  toggleWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    padding: spacing.xl,
    paddingBottom: spacing.xxl,
  },

  toggle: {
    paddingVertical: 20,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },

  toggleOnline: {
    backgroundColor: colors.error,
  },

  toggleOffline: {
    backgroundColor: colors.brand,
  },

  toggleTxt: {
    fontWeight: "900",
    fontSize: 18,
    letterSpacing: 1,
  },

  topPulse: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    padding: spacing.lg,
    alignItems: "center",
  },

  statusCap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#fff",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.pill,
  },

  pulse: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.success,
  },

  statusTxt: {
    fontWeight: "700",
    color: colors.onSurface,
  },

  modalBg: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },

  requestCard: {
    backgroundColor: "#09090B",
    padding: spacing.xl,
    paddingBottom: spacing.xxl,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    gap: spacing.md,
  },

  reqTitle: {
    color: "#A1A1AA",
    fontWeight: "700",
    textTransform: "uppercase",
    fontSize: 12,
    letterSpacing: 1,
  },

  reqAmt: {
    color: colors.brand,
    fontSize: 48,
    fontWeight: "900",
  },

  reqRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
  },

  reqAddr: {
    color: "#fff",
    flex: 1,
  },

  reqMetaRow: {
    flexDirection: "row",
    gap: 6,
  },

  reqMeta: {
    color: "#A1A1AA",
    fontWeight: "600",
  },

  accept: {
    backgroundColor: colors.brand,
    paddingVertical: 24,
    borderRadius: radius.pill,
    alignItems: "center",
    marginTop: spacing.sm,
  },

  acceptTxt: {
    color: colors.onBrandSecondary,
    fontWeight: "900",
    fontSize: 20,
    letterSpacing: 2,
  },

  decline: {
    color: "#A1A1AA",
    textAlign: "center",
    fontWeight: "600",
    padding: 8,
  },
});