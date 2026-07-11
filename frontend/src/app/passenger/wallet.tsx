import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, Pressable, ScrollView, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, spacing, radius, shadow } from "../../theme";
import { api } from "../../api";
import { useAuth } from "../../auth";

const PRESETS = [100, 200, 500, 1000];

export default function Wallet() {
  const { refresh } = useAuth();
  const [balance, setBalance] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => { try { const r = await api.wallet(); setBalance(r.balance); } catch {} };
  useEffect(() => { load(); }, []);

  const topup = async (amt: number) => {
    setBusy(true);
    try { const r = await api.walletTopup(amt); setBalance(r.balance); await refresh(); } catch {} finally { setBusy(false); }
  };

  return (
  <SafeAreaView
    style={{ flex: 1, backgroundColor: colors.surface }}
    edges={["top"]}
    testID="wallet-screen"
  >
    <ScrollView
      contentContainerStyle={{
        padding: spacing.xl,
        paddingBottom: 60,
      }}
    >
      <Text style={s.title}>Wallet</Text>

      <View style={[s.balanceCard, shadow.card]}>
        <Text style={s.balanceLbl}>RideGo balance</Text>

        {balance == null ? (
          <ActivityIndicator color={colors.onBrandPrimary} />
        ) : (
          <Text style={s.balanceVal} testID="wallet-balance">
            ₹{balance.toFixed(2)}
          </Text>
        )}

        <View style={s.row}>
          <View style={s.miniStat}>
            <Text style={s.miniLbl}>Currency</Text>
            <Text style={s.miniVal}>INR</Text>
          </View>

          <View style={s.miniStat}>
            <Text style={s.miniLbl}>Status</Text>
            <Text style={s.miniVal}>Active</Text>
          </View>
        </View>
      </View>

      <Text style={s.section}>Add money</Text>

      <View style={s.grid}>
        {PRESETS.map((p) => (
          <Pressable
            testID={`topup-${p}`}
            key={p}
            disabled={busy}
            onPress={() => topup(p)}
            style={[s.preset, busy && { opacity: 0.6 }]}
          >
            <Text style={s.presetTxt}>+ ₹{p}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={s.section}>Payment methods</Text>

      {[
        {
          id: "razorpay",
          label: "Razorpay (UPI, Cards, Net Banking)",
          icon: "card" as const,
        },
        {
          id: "cash",
          label: "Cash",
          icon: "cash" as const,
        },
      ].map((m) => (
        <View key={m.id} style={s.method}>
          <Ionicons
            name={m.icon}
            size={20}
            color={colors.onSurface}
          />

          <Text style={s.methodTxt}>
            {m.label}
          </Text>

          <Ionicons
            name="checkmark-circle"
            size={18}
            color={colors.success}
          />
        </View>
      ))}

      <Text style={s.note}>
        💡 Razorpay test-mode wired. Add RAZORPAY_KEY_ID to backend env to
        enable real checkout.
      </Text>
    </ScrollView>
  </SafeAreaView>
);
}

const s = StyleSheet.create({
  title: {
    fontSize: 28,
    fontWeight: "800",
    color: colors.onSurface,
    marginBottom: spacing.lg,
  },

  balanceCard: {
    backgroundColor: colors.brandPrimary,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.md,
  },

  balanceLbl: {
    color: "rgba(255,255,255,0.7)",
    fontWeight: "600",
  },

  balanceVal: {
    color: colors.brand,
    fontSize: 40,
    fontWeight: "800",
  },

  row: {
    flexDirection: "row",
    gap: spacing.lg,
    marginTop: spacing.sm,
  },

  miniStat: {
    flex: 1,
    backgroundColor: "rgba(255,255,255,0.08)",
    padding: 10,
    borderRadius: radius.md,
  },

  miniLbl: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 11,
  },

  miniVal: {
    color: "#fff",
    fontWeight: "700",
    marginTop: 2,
  },

  section: {
    marginTop: spacing.xl,
    fontWeight: "800",
    color: colors.onSurface,
    fontSize: 16,
    marginBottom: spacing.md,
  },

  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md,
  },

  preset: {
    flexBasis: "48%",
    backgroundColor: colors.surfaceSecondary,
    paddingVertical: 16,
    borderRadius: radius.md,
    alignItems: "center",
  },

  presetTxt: {
    fontWeight: "800",
    color: colors.onSurface,
    fontSize: 16,
  },

  method: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    padding: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    marginBottom: 8,
  },

  methodTxt: {
    flex: 1,
    fontWeight: "600",
    color: colors.onSurface,
  },

  note: {
    color: colors.muted,
    fontSize: 12,
    marginTop: spacing.xl,
    lineHeight: 18,
  },
});