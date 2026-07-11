import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, Pressable, ActivityIndicator, Linking, Modal } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, spacing, radius, shadow } from "../../theme";
import { LeafletMap } from "../../LeafletMap";
import { api } from "../../api";

const STATUS_LABEL: Record<string, string> = {
  requested: "Finding driver...",
  accepted: "Driver on the way",
  arrived: "Driver has arrived",
  in_progress: "On trip",
  completed: "Trip completed",
  cancelled: "Trip cancelled",
  no_driver: "No drivers nearby",
};

export default function RideScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [ride, setRide] = useState<any>(null);
  const [sosOpen, setSosOpen] = useState(false);
  const [rated, setRated] = useState(false);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const r = await api.ride(id!);
        if (!alive) return;
        setRide(r);
        // Auto-progress for demo: when driver is at pickup, \"arrive\"; when at drop, \"complete\"
        if (r.status === "accepted" && r.driver_lat && Math.abs(r.driver_lat - r.pickup_lat) < 0.0005 && Math.abs(r.driver_lng - r.pickup_lng) < 0.0005) {
          await api.arriveRide(id!);
        }
        if (r.status === "arrived") {
          await api.startRide(id!);
        }
        if (r.status === "in_progress" && r.driver_lat && Math.abs(r.driver_lat - r.drop_lat) < 0.0005 && Math.abs(r.driver_lng - r.drop_lng) < 0.0005) {
          await api.completeRide(id!);
        }
      } catch {}
    };
    tick();
    const t = setInterval(tick, 2000);
    // Auto-accept after 2s if requested
    const autoAccept = setTimeout(async () => {
      try {
        const r = await api.ride(id!);
        if (r.status === "requested" && r.driver_id) await api.acceptRide(id!);
      } catch {}
    }, 1800);
    return () => { alive = false; clearInterval(t); clearTimeout(autoAccept); };
  }, [id]);

  const cancel = async () => {
    try { await api.cancelRide(id!); router.replace("/passenger"); } catch {}
  };

  const triggerSos = async () => {
    if (!ride) return;
    try {
      await api.sos(ride.pickup_lat, ride.pickup_lng, ride.id);
      Linking.openURL("tel:112").catch(() => {});
    } catch {}
    setSosOpen(false);
  };

  if (!ride) return <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}><ActivityIndicator color={colors.brand} /></View>;

  const markers: any[] = [
    { id: "p", lat: ride.pickup_lat, lng: ride.pickup_lng, color: "pickup", emoji: "●" },
    { id: "d", lat: ride.drop_lat, lng: ride.drop_lng, color: "drop", emoji: "■" },
  ];
  if (ride.driver_lat) markers.push({ id: "v", lat: ride.driver_lat, lng: ride.driver_lng, emoji: ride.category === "bike" ? "🛵" : ride.category === "auto" ? "🛺" : "🚗" });

  const isDone = ride.status === "completed" || ride.status === "cancelled";

  return (
    <View style={{ flex: 1 }} testID="ride-screen">
      <View style={{ flex: 1 }}>
        <LeafletMap
          center={{ lat: ride.pickup_lat, lng: ride.pickup_lng }}
          zoom={14}
          markers={markers}
          polyline={ride.geometry}
        />
      </View>

      <SafeAreaView edges={["top"]} style={styles.topBar}>
        <View style={[styles.statusPill, shadow.card]} testID="ride-status">
          <View style={[styles.statusDot, { backgroundColor: isDone ? colors.muted : colors.success }]} />
          <Text style={styles.statusTxt}>{STATUS_LABEL[ride.status] || ride.status}</Text>
        </View>
      </SafeAreaView>

      <View style={[styles.card, shadow.card]}>
        {!isDone ? (
          <>
            <View style={styles.driverRow}>
              <View style={styles.avatar}><Text style={styles.avatarTxt}>{(ride.driver_name || "?").slice(0, 1)}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.dName}>{ride.driver_name || "Searching..."}</Text>
                <Text style={styles.dMeta}>{ride.driver_vehicle_make} · {ride.driver_vehicle_plate}</Text>
              </View>
              <View style={styles.rating}>
                <Ionicons name="star" size={14} color={colors.brand} />
                <Text style={styles.ratingTxt}>{(ride.driver_rating || 5).toFixed(1)}</Text>
              </View>
            </View>

            <View style={styles.actionsRow}>
              <Pressable testID="chat-btn" style={styles.actionBtn}><Ionicons name="chatbubble" size={18} color={colors.onSurface} /><Text style={styles.actionTxt}>Chat</Text></Pressable>
              <Pressable testID="call-btn" style={styles.actionBtn} onPress={() => Linking.openURL("tel:+919000000000")}>
                <Ionicons name="call" size={18} color={colors.onSurface} />
                <Text style={styles.actionTxt}>Call</Text>
              </Pressable>
              <Pressable testID="sos-btn" style={[styles.actionBtn, styles.sosBtn]} onPress={() => setSosOpen(true)}>
                <Ionicons name="warning" size={18} color={colors.onError} />
                <Text style={[styles.actionTxt, { color: colors.onError }]}>SOS</Text>
              </Pressable>
            </View>

            <View style={styles.fareRow}>
              <Text style={styles.fareLbl}>Fare</Text>
              <Text style={styles.fareVal}>₹{ride.fare}</Text>
            </View>

            <Pressable testID="cancel-ride-btn" onPress={cancel}>
              <Text style={styles.cancel}>Cancel ride</Text>
            </Pressable>
          </>
        ) : (
          <View style={{ gap: spacing.md }}>
            <Text style={styles.doneTitle}>{ride.status === "completed" ? "Trip completed 🎉" : "Trip cancelled"}</Text>
            {ride.status === "completed" && (
              <>
                <View style={styles.fareRow}>
                  <Text style={styles.fareLbl}>Total · {ride.payment_method}</Text>
                  <Text style={styles.fareVal}>₹{ride.fare}</Text>
                </View>
                {!rated && (
                  <View style={styles.starsRow}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Pressable testID={`rate-${n}`} key={n} onPress={async () => { await api.rateRide(ride.id, n); setRated(true); }}>
                        <Ionicons name="star" size={36} color={colors.brand} />
                      </Pressable>
                    ))}
                  </View>
                )}
              </>
            )}
            <Pressable testID="ride-done-btn" style={styles.cta} onPress={() => router.replace("/passenger")}>
              <Text style={styles.ctaTxt}>Done</Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* SOS confirmation modal */}
      <Modal transparent visible={sosOpen} animationType="fade" onRequestClose={() => setSosOpen(false)}>
        <View style={styles.modalBg}>
          <View style={styles.modalCard} testID="sos-modal">
            <Ionicons name="warning" size={36} color={colors.error} style={{ alignSelf: "center" }} />
            <Text style={styles.modalTitle}>Trigger SOS?</Text>
            <Text style={styles.modalSub}>We will call your emergency number and share your location with your emergency contact.</Text>
            <Pressable testID="sos-confirm" style={[styles.cta, { backgroundColor: colors.error }]} onPress={triggerSos}>
              <Text style={[styles.ctaTxt, { color: colors.onError }]}>Yes, call now</Text>
            </Pressable>
            <Pressable onPress={() => setSosOpen(false)}><Text style={styles.cancel}>Cancel</Text></Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    alignItems: "center",
    padding: spacing.lg,
  },

  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surface,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.pill,
  },

  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },

  statusTxt: {
    fontWeight: "700",
    color: colors.onSurface,
  },

  card: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surface,
    padding: spacing.xl,
    paddingBottom: spacing.xl + 8,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    gap: spacing.md,
  },

  driverRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.brand,
    alignItems: "center",
    justifyContent: "center",
  },

  avatarTxt: {
    color: colors.onBrandSecondary,
    fontWeight: "800",
    fontSize: 18,
  },

  dName: {
    fontWeight: "800",
    color: colors.onSurface,
    fontSize: 16,
  },

  dMeta: {
    color: colors.muted,
    fontSize: 12,
  },

  rating: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },

  ratingTxt: {
    fontWeight: "700",
    color: colors.onSurface,
  },

  actionsRow: {
    flexDirection: "row",
    gap: 8,
  },

  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
  },

  sosBtn: {
    backgroundColor: colors.error,
  },

  actionTxt: {
    fontWeight: "700",
    color: colors.onSurface,
  },

  fareRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: spacing.md,
  },

  fareLbl: {
    color: colors.muted,
    fontWeight: "600",
    textTransform: "capitalize",
  },

  fareVal: {
    fontWeight: "800",
    fontSize: 22,
    color: colors.onSurface,
  },

  cancel: {
    textAlign: "center",
    color: colors.error,
    fontWeight: "600",
    padding: 6,
  },

  doneTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.onSurface,
    textAlign: "center",
  },

  starsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
  },

  cta: {
    backgroundColor: colors.brand,
    paddingVertical: 16,
    borderRadius: radius.pill,
    alignItems: "center",
  },

  ctaTxt: {
    color: colors.onBrandSecondary,
    fontWeight: "800",
    fontSize: 16,
  },

  modalBg: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },

  modalCard: {
    backgroundColor: colors.surface,
    padding: spacing.xl,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    gap: spacing.md,
  },

  modalTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.onSurface,
    textAlign: "center",
  },

  modalSub: {
    color: colors.muted,
    textAlign: "center",
    lineHeight: 20,
  },
});