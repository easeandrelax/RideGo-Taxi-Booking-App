import React, { useEffect, useState, useCallback } from "react";
import { View, Text, StyleSheet, FlatList, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, spacing, radius } from "../../theme";
import { api } from "../../api";

const ST: Record<string, { c: string; l: string }> = {
  completed: { c: colors.success, l: "Completed" },
  cancelled: { c: colors.muted, l: "Cancelled" },
  in_progress: { c: colors.info, l: "On trip" },
  accepted: { c: colors.info, l: "Driver coming" },
  arrived: { c: colors.brand, l: "Arrived" },
  requested: { c: colors.warning, l: "Searching" },
  no_driver: { c: colors.error, l: "No driver" },
};
export default function Activity() {
  const [rides, setRides] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    setRefreshing(true);
    try { setRides(await api.rides()); } catch {} finally { setRefreshing(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
 return (
  <SafeAreaView
    style={{ flex: 1, backgroundColor: colors.surface }}
    edges={["top"]}
    testID="activity-screen"
  >
    <Text style={s.title}>Your trips</Text>

    <FlatList
      data={rides}
      contentContainerStyle={{
        paddingHorizontal: spacing.xl,
        paddingBottom: 40,
      }}
      keyExtractor={(i) => i.id}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={load}
        />
      }
      ListEmptyComponent={
        <Text style={s.empty}>
          No trips yet. Book your first ride!
        </Text>
      }
      renderItem={({ item }) => {
        const st = ST[item.status] || {
          c: colors.muted,
          l: item.status,
        };

        return (
          <View style={s.card} testID="activity-row">
            <View style={s.cardTop}>
              <Text style={s.dateTxt}>
                {new Date(item.created_at).toLocaleDateString()}
              </Text>

              <View
                style={[
                  s.badge,
                  { backgroundColor: st.c + "22" },
                ]}
              >
                <Text
                  style={[
                    s.badgeTxt,
                    { color: st.c },
                  ]}
                >
                  {st.l}
                </Text>
              </View>
            </View>

            <View style={{ marginTop: 8 }}>
              <View style={s.routeRow}>
                <Ionicons
                  name="location"
                  size={14}
                  color={colors.success}
                />
                <Text
                  style={s.routeTxt}
                  numberOfLines={1}
                >
                  {item.pickup_address}
                </Text>
              </View>

              <View style={s.routeRow}>
                <Ionicons
                  name="flag"
                  size={14}
                  color={colors.error}
                />
                <Text
                  style={s.routeTxt}
                  numberOfLines={1}
                >
                  {item.drop_address}
                </Text>
              </View>
            </View>

            <View style={s.cardBot}>
              <Text style={s.cat}>
                {item.category}
              </Text>

              <Text style={s.fare}>
                ₹{item.fare}
              </Text>
            </View>
          </View>
        );
      }}
    />
  </SafeAreaView>
);
}

const s = StyleSheet.create({
  title: {
    fontSize: 28,
    fontWeight: "800",
    color: colors.onSurface,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },

  empty: {
    color: colors.muted,
    textAlign: "center",
    marginTop: 60,
  },

  card: {
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.lg,
    borderRadius: radius.lg,
    marginBottom: spacing.md,
  },

  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  dateTxt: {
    color: colors.muted,
    fontWeight: "600",
    fontSize: 12,
  },

  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },

  badgeTxt: {
    fontWeight: "700",
    fontSize: 11,
  },

  routeRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    paddingVertical: 4,
  },

  routeTxt: {
    flex: 1,
    color: colors.onSurface,
    fontSize: 13,
  },

  cardBot: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: 10,
    marginTop: 10,
  },

  cat: {
    textTransform: "capitalize",
    fontWeight: "600",
    color: colors.onSurfaceSecondary,
  },

  fare: {
    fontWeight: "800",
    color: colors.onSurface,
    fontSize: 18,
  },
});