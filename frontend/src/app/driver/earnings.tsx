import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, spacing, radius } from "../../theme";
import { api } from "../../api";

export default function Earnings() {
  const [e, setE] = useState<any>(null);

  useEffect(() => {
    (async () => {
      try {
        setE(await api.driverEarnings());
      } catch {}
    })();
  }, []);

  if (!e) {
    return (
      <SafeAreaView
        style={{
          flex: 1,
          backgroundColor: "#09090B",
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <ActivityIndicator color={colors.brand} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: "#09090B" }}
      edges={["top"]}
      testID="earnings-screen"
    >
      <ScrollView
        contentContainerStyle={{
          padding: spacing.xl,
          paddingBottom: 60,
        }}
      >
        <Text style={s.title}>Earnings</Text>

        <View style={s.bigCard}>
          <Text style={s.lbl}>Today</Text>
          <Text style={s.big}>₹{e.today.toFixed(0)}</Text>
          <Text style={s.metaTxt}>
            {e.trip_count_today} trips
          </Text>
        </View>

        <View style={s.row}>
          <View style={s.mini}>
            <Text style={s.miniLbl}>This week</Text>
            <Text style={s.miniVal}>
              ₹{e.week.toFixed(0)}
            </Text>
          </View>

          <View style={s.mini}>
            <Text style={s.miniLbl}>All-time</Text>
            <Text style={s.miniVal}>
              ₹{e.all_time.toFixed(0)}
            </Text>
          </View>
        </View>

        <View style={s.ratingCard}>
          <Ionicons
            name="star"
            size={24}
            color={colors.brand}
          />
          <Text style={s.ratingVal}>
            {e.rating.toFixed(1)}
          </Text>
          <Text style={s.ratingLbl}>
            Average rating
          </Text>
        </View>

        <Text style={s.section}>Recent trips</Text>

        {e.rides.length === 0 && (
          <Text style={{ color: "#71717A" }}>
            No completed trips yet.
          </Text>
        )}

        {e.rides.map((r: any) => (
          <View key={r.id} style={s.tripRow}>
            <View style={{ flex: 1 }}>
              <Text
                style={s.tripAddr}
                numberOfLines={1}
              >
                {r.drop_address}
              </Text>

              <Text style={s.tripMeta}>
                {r.distance_km} km · {r.category}
              </Text>
            </View>

            <Text style={s.tripFare}>
              ₹{r.fare}
            </Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  title: {
    color: "#fff",
    fontSize: 28,
    fontWeight: "800",
    marginBottom: spacing.lg,
  },

  bigCard: {
    backgroundColor: colors.brand,
    padding: spacing.xl,
    borderRadius: radius.lg,
  },

  lbl: {
    color: colors.onBrandSecondary,
    opacity: 0.7,
    fontWeight: "700",
  },

  big: {
    color: colors.onBrandSecondary,
    fontSize: 56,
    fontWeight: "900",
  },

  metaTxt: {
    color: colors.onBrandSecondary,
    opacity: 0.7,
  },

  row: {
    flexDirection: "row",
    gap: spacing.md,
    marginTop: spacing.md,
  },

  mini: {
    flex: 1,
    backgroundColor: "#18181B",
    padding: spacing.lg,
    borderRadius: radius.md,
  },

  miniLbl: {
    color: "#71717A",
    fontWeight: "600",
  },

  miniVal: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "800",
    marginTop: 4,
  },

  ratingCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#18181B",
    padding: spacing.lg,
    borderRadius: radius.md,
    marginTop: spacing.md,
  },

  ratingVal: {
    color: "#fff",
    fontSize: 28,
    fontWeight: "800",
  },

  ratingLbl: {
    color: "#71717A",
    flex: 1,
  },

  section: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "800",
    marginTop: spacing.xl,
    marginBottom: spacing.md,
  },

  tripRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: spacing.md,
    backgroundColor: "#18181B",
    borderRadius: radius.md,
    marginBottom: 8,
    gap: 12,
  },

  tripAddr: {
    color: "#fff",
    fontWeight: "600",
  },

  tripMeta: {
    color: "#71717A",
    fontSize: 12,
    marginTop: 2,
  },

  tripFare: {
    color: colors.brand,
    fontWeight: "800",
    fontSize: 16,
  },
});