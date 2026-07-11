import React from "react";
import { View, Text, StyleSheet, Pressable, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { colors, spacing, radius } from "../../theme";
import { useAuth } from "../../auth";

export default function Profile() {
  const { user, signOut, setRole } = useAuth();
  const router = useRouter();

  if (!user) return null;

  const isDriver = user.role === "driver";

  const items = [
    { icon: "person" as const, label: "Edit profile" },
    { icon: "location" as const, label: "Saved places" },
    { icon: "card" as const, label: "Payment methods" },
    { icon: "notifications" as const, label: "Notifications" },
    { icon: "shield-checkmark" as const, label: "Safety" },
    { icon: "help-circle" as const, label: "Help & support" },
  ];
  return (
  <SafeAreaView
    style={{ flex: 1, backgroundColor: colors.surface }}
    edges={["top"]}
    testID="profile-screen"
  >
    <ScrollView
      contentContainerStyle={{ padding: spacing.xl, paddingBottom: 60 }}
    >
      <View style={s.header}>
        <View style={s.avatar}>
          <Text style={s.avatarTxt}>
            {user.name.slice(0, 1).toUpperCase()}
          </Text>
        </View>

        <View style={{ flex: 1 }}>
          <Text style={s.name} testID="profile-name">
            {user.name}
          </Text>

          <Text style={s.email}>
            {user.email}
          </Text>

          <View style={s.ratingRow}>
            <Ionicons
              name="star"
              size={14}
              color={colors.brand}
            />
            <Text style={s.ratingTxt}>
              {(user.rating || 5).toFixed(1)}
            </Text>
            <Text style={s.dot}>·</Text>
            <Text style={s.role}>
              {user.role}
            </Text>
          </View>
        </View>
      </View>

      <Pressable
        testID="switch-role-btn"
        style={s.switchCard}
        onPress={() =>
          setRole(isDriver ? "passenger" : "driver").then(() =>
            router.replace(isDriver ? "/passenger" : "/driver")
          )
        }
      >
        <Ionicons
          name={isDriver ? "person" : "car"}
          size={22}
          color={colors.onBrandSecondary}
        />
        <Text style={s.switchTxt}>
          Switch to {isDriver ? "Passenger" : "Driver"} mode
        </Text>
        <Ionicons
          name="chevron-forward"
          size={20}
          color={colors.onBrandSecondary}
        />
      </Pressable>

      {items.map((it) => (
        <Pressable key={it.label} style={s.row}>
          <Ionicons
            name={it.icon}
            size={20}
            color={colors.onSurface}
          />
          <Text style={s.rowTxt}>
            {it.label}
          </Text>
          <Ionicons
            name="chevron-forward"
            size={18}
            color={colors.muted}
          />
        </Pressable>
      ))}

      <Pressable
        testID="signout-btn"
        style={[s.row, { marginTop: spacing.xl }]}
        onPress={() =>
          signOut().then(() => router.replace("/onboarding"))
        }
      >
        <Ionicons
          name="log-out"
          size={20}
          color={colors.error}
        />
        <Text style={[s.rowTxt, { color: colors.error }]}>
          Sign out
        </Text>
      </Pressable>
    </ScrollView>
  </SafeAreaView>
);
}

const s = StyleSheet.create({
  header: {
    flexDirection: "row",
    gap: spacing.md,
    alignItems: "center",
    paddingVertical: spacing.lg,
  },

  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.brand,
    alignItems: "center",
    justifyContent: "center",
  },

  avatarTxt: {
    color: colors.onBrandSecondary,
    fontWeight: "800",
    fontSize: 24,
  },

  name: {
    fontWeight: "800",
    color: colors.onSurface,
    fontSize: 22,
  },

  email: {
    color: colors.muted,
    marginTop: 2,
  },

  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
  },

  ratingTxt: {
    fontWeight: "700",
    color: colors.onSurface,
  },

  dot: {
    color: colors.muted,
    paddingHorizontal: 4,
  },

  role: {
    color: colors.muted,
    textTransform: "capitalize",
  },

  switchCard: {
    backgroundColor: colors.brand,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: spacing.md,
    borderRadius: radius.lg,
    marginVertical: spacing.lg,
  },

  switchTxt: {
    flex: 1,
    fontWeight: "800",
    color: colors.onBrandSecondary,
  },

  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },

  rowTxt: {
    flex: 1,
    fontWeight: "600",
    color: colors.onSurface,
    fontSize: 15,
  },
});