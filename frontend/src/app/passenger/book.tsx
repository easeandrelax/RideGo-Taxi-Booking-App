import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, spacing, radius, shadow } from "../../theme";
import { LeafletMap } from "../../LeafletMap";
import { api } from "../../api";

// Helper function implementing the Haversine formula to compute distance in km
function getHaversineDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371; // Earth's radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export default function BookRide() {
  const router = useRouter();
  const p = useLocalSearchParams<{ pickup_lat: string; pickup_lng: string; drop_lat: string; drop_lng: string; drop_address: string; drop_name: string }>();
  
  const pickup = {
    lat: parseFloat(p.pickup_lat ?? "0"),
    lng: parseFloat(p.pickup_lng ?? "0"),
  };

  const drop = {
    lat: parseFloat(p.drop_lat ?? "0"),
    lng: parseFloat(p.drop_lng ?? "0"),
  };

  const [est, setEst] = useState<any>(null);
  const [sel, setSel] = useState<string>("sedan");
  const [payMethod, setPayMethod] = useState<"cash" | "wallet" | "razorpay">("cash");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!pickup.lat || !pickup.lng || !drop.lat || !drop.lng) return;
    (async () => {
      setBusy(true);
      setErrorMsg(null);
      setEst(null);
      try {
        const r = await api.estimate({
          pickup_lat: pickup.lat,
          pickup_lng: pickup.lng,
          drop_lat: drop.lat,
          drop_lng: drop.lng
        });
        setEst(r);
        if (r && r.quotes && r.quotes.length > 0) {
          if (!r.quotes.some((q: any) => q.category === sel)) {
            setSel(r.quotes[0].category);
          }
        }
      } catch (e: any) {
        setErrorMsg(e.message || "Failed to calculate route and fare");
      } finally {
        setBusy(false);
      }
    })();
  }, [pickup.lat, pickup.lng, drop.lat, drop.lng]);

  const confirm = async () => {
    if (!est) return;
    setBusy(true);
    try {
      const selectedQuote = est.quotes.find((q: any) => q.category === sel);
      const r = await api.book({
        pickup_lat: pickup.lat, pickup_lng: pickup.lng, pickup_address: "Current location",
        drop_lat: drop.lat, drop_lng: drop.lng, drop_address: p.drop_address,
        category: sel, payment_method: payMethod,
        fare: selectedQuote?.fare
      });
      router.replace({ pathname: "/passenger/ride", params: { id: r.id } });
    } catch (e: any) { console.warn(e); } finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1 }} testID="book-screen">
      <View style={{ height: "40%" }}>
        <LeafletMap
          center={{ lat: (pickup.lat + drop.lat) / 2, lng: (pickup.lng + drop.lng) / 2 }}
          zoom={13}
          markers={[
            { id: "p", lat: pickup.lat, lng: pickup.lng, color: "pickup", emoji: "●" },
            { id: "d", lat: drop.lat, lng: drop.lng, color: "drop", emoji: "■" },
          ]}
          polyline={est?.geometry}
        />
      </View>

      <SafeAreaView edges={["top"]} style={styles.topBar}>
        <Pressable testID="book-back" onPress={() => router.back()} style={[styles.back, shadow.card]}>
          <Ionicons name="chevron-back" size={24} color={colors.onSurface} />
        </Pressable>
      </SafeAreaView>

      <View style={[styles.sheet, shadow.card]}>
        <View style={styles.handle} />
        <View style={styles.tripRow}>
          <View style={styles.dotsCol}>
            <View style={[styles.dot, { backgroundColor: colors.success }]} />
            <View style={styles.line} />
            <View style={[styles.dot, { backgroundColor: colors.error }]} />
          </View>
          <View style={{ flex: 1, gap: 12 }}>
            <Text style={styles.tripTxt} numberOfLines={1}>Current location</Text>
            <Text style={styles.tripTxt} numberOfLines={1}>{p.drop_name}</Text>
          </View>
        </View>

        <Text style={styles.section}>Choose ride</Text>
        
        {errorMsg ? (
          <View style={styles.errBox} testID="routing-error">
            <Ionicons name="alert-circle" size={22} color={colors.error} />
            <Text style={styles.errTxt}>{errorMsg}</Text>
          </View>
        ) : !est ? (
          <ActivityIndicator color={colors.brand} style={{ marginTop: 24, marginBottom: 24 }} />
        ) : (
          <>
            <ScrollView style={{ maxHeight: 160 }}>
              {est.quotes.map((q: any) => {
                const active = sel === q.category;
                return (
                  <Pressable testID={`vehicle-${q.category}`} key={q.category} onPress={() => setSel(q.category)} style={[styles.vRow, active && styles.vRowActive]}>
                    <Text style={{ fontSize: 28 }}>{q.emoji}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.vName}>{q.label}</Text>
                      <Text style={styles.vMeta}>{q.eta_min} min · {q.seats} seats</Text>
                    </View>
                    <Text style={styles.vPrice}>₹{q.fare}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Dynamic Fare Breakdown Card */}
            {(() => {
              const q = est.quotes.find((qi: any) => qi.category === sel);
              if (!q) return null;
              const distFare = Math.round(est.distance_km * q.distance_rate);
              const timeFare = Math.round(est.duration_min * q.time_rate);
              return (
                <View style={styles.breakdownCard} testID="fare-breakdown">
                  <View style={styles.breakdownRow}>
                    <Text style={styles.breakdownLabel}>Road Distance & Est. Time</Text>
                    <Text style={styles.breakdownVal}>{est.distance_km} km / {est.duration_min} mins</Text>
                  </View>
                  <View style={styles.breakdownDivider} />
                  <View style={styles.breakdownRow}>
                    <Text style={styles.breakdownSubLabel}>Base Fare</Text>
                    <Text style={styles.breakdownSubVal}>₹{q.base_fare}</Text>
                  </View>
                  <View style={styles.breakdownRow}>
                    <Text style={styles.breakdownSubLabel}>Distance Charge (₹{q.distance_rate}/km)</Text>
                    <Text style={styles.breakdownSubVal}>+ ₹{distFare}</Text>
                  </View>
                  <View style={styles.breakdownRow}>
                    <Text style={styles.breakdownSubLabel}>Travel Time Charge (₹{q.time_rate}/min)</Text>
                    <Text style={styles.breakdownSubVal}>+ ₹{timeFare}</Text>
                  </View>
                  <View style={styles.breakdownDivider} />
                  <View style={styles.breakdownRow}>
                    <Text style={styles.breakdownTotalLabel}>Total Fare</Text>
                    <Text style={styles.breakdownTotalVal}>₹{q.fare}</Text>
                  </View>
                </View>
              );
            })()}
          </>
        )}

        <View style={styles.payRow}>
          {(["cash", "wallet", "razorpay"] as const).map((m) => (
            <Pressable testID={`pay-${m}`} key={m} onPress={() => setPayMethod(m)} style={[styles.payPill, payMethod === m && styles.payPillActive]}>
              <Ionicons name={m === "cash" ? "cash" : m === "wallet" ? "wallet" : "card"} size={14} color={payMethod === m ? colors.onBrandSecondary : colors.onSurfaceSecondary} />
              <Text style={[styles.payTxt, payMethod === m && { color: colors.onBrandSecondary }]}>{m === "razorpay" ? "Razorpay" : m === "wallet" ? "Wallet" : "Cash"}</Text>
            </Pressable>
          ))}
        </View>

        <Pressable testID="confirm-ride-btn" onPress={confirm} disabled={!est || busy || !!errorMsg} style={[styles.cta, (!est || busy || !!errorMsg) && { opacity: 0.6 }]}>
          {busy ? <ActivityIndicator color={colors.onBrandSecondary} /> : <Text style={styles.ctaTxt}>Confirm ride · ₹{est?.quotes?.find((q: any) => q.category === sel)?.fare ?? "—"}</Text>}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: { position: "absolute", top: 0, left: 0, right: 0, padding: spacing.lg },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  sheet: { position: "absolute", bottom: 0, left: 0, right: 0, backgroundColor: colors.surface, padding: spacing.xl, paddingBottom: spacing.xl, borderTopLeftRadius: 28, borderTopRightRadius: 28, gap: spacing.sm },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.surfaceTertiary },
  tripRow: { flexDirection: "row", gap: 12 },
  dotsCol: { alignItems: "center", paddingTop: 4 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  line: { width: 2, height: 24, backgroundColor: colors.surfaceTertiary, marginVertical: 2 },
  tripTxt: { fontSize: 15, color: colors.onSurface, fontWeight: "600" },
  section: { fontWeight: "800", color: colors.onSurface, fontSize: 16, marginTop: 2 },
  vRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: 10, paddingHorizontal: 12, borderRadius: radius.md, borderWidth: 1.5, borderColor: "transparent", marginBottom: 4 },
  vRowActive: { borderColor: colors.brandPrimary, backgroundColor: colors.surfaceSecondary },
  vName: { fontWeight: "700", color: colors.onSurface, fontSize: 16 },
  vMeta: { color: colors.muted, fontSize: 12 },
  vPrice: { fontWeight: "800", color: colors.onSurface, fontSize: 16 },
  errBox: { flexDirection: "row", gap: 8, backgroundColor: "#FEF2F2", padding: 12, borderRadius: radius.md, alignItems: "center", borderColor: "#FCA5A5", borderWidth: 1, marginVertical: 8 },
  errTxt: { color: colors.error, fontWeight: "600", fontSize: 13, flex: 1 },
  breakdownCard: { backgroundColor: colors.surfaceSecondary, padding: 12, borderRadius: radius.md, gap: 4, marginVertical: 4 },
  breakdownRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  breakdownLabel: { color: colors.onSurfaceSecondary, fontSize: 12, fontWeight: "700" },
  breakdownVal: { color: colors.onSurface, fontSize: 12, fontWeight: "700" },
  breakdownSubLabel: { color: colors.muted, fontSize: 11 },
  breakdownSubVal: { color: colors.onSurfaceSecondary, fontSize: 11 },
  breakdownTotalLabel: { color: colors.onSurface, fontWeight: "800", fontSize: 13 },
  breakdownTotalVal: { color: colors.brand, fontWeight: "800", fontSize: 15 },
  breakdownDivider: { height: 1, backgroundColor: colors.border, marginVertical: 3 },
  payRow: { flexDirection: "row", gap: 8, marginTop: 4 },
  payPill: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: colors.surfaceSecondary },
  payPillActive: { backgroundColor: colors.brand },
  payTxt: { fontWeight: "700", color: colors.onSurfaceSecondary, fontSize: 12 },
  cta: { backgroundColor: colors.brand, paddingVertical: 16, borderRadius: radius.pill, alignItems: "center", marginTop: 4 },
  ctaTxt: { color: colors.onBrandSecondary, fontWeight: "800", fontSize: 16 },
});