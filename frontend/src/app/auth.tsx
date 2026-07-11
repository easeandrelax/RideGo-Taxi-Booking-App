import React, { useState } from "react";
import { View, Text, StyleSheet, Pressable, TextInput, KeyboardAvoidingView, Platform, ActivityIndicator, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, spacing, radius } from "./../theme";
import { api } from "./../api";
import { useAuth } from "./../auth";

export default function Auth() {
  const router = useRouter();
  const { signIn } = useAuth();
  
  // Auth state modes: "login" | "register"
  const [mode, setMode] = useState<"login" | "register">("login");
  const [step, setStep] = useState<"form" | "otp">("form");
  
  // Form fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<"passenger" | "driver">("passenger");
  const [otp, setOtp] = useState("");

  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const validate = () => {
    setErr(null);
    setSuccess(null);
    
    const emailTrimmed = email.trim();
    if (!emailTrimmed.includes("@") || emailTrimmed.split("@")[1]?.indexOf(".") === -1) {
      setErr("Enter a valid email address");
      return false;
    }
    
    if (mode === "register") {
      if (name.trim().length === 0) {
        setErr("Name is required for registration");
        return false;
      }
      if (phone.trim().length < 10) {
        setErr("Phone number must be at least 10 digits");
        return false;
      }
    }
    
    if (password.length < 6) {
      setErr("Password must be at least 6 characters");
      return false;
    }
    
    return true;
  };

  const handleFormSubmit = async () => {
    if (!validate()) return;
    setBusy(true);
    try {
      if (mode === "register") {
        const r = await api.register(
          name.trim(),
          email.trim(),
          phone.trim(),
          password,
          role
        );
        setDevOtp(r.dev_otp || null);
        setSuccess("Registration successful! Code sent to email.");
        setStep("otp");
      } else {
        const r = await api.login(email.trim(), password);
        if (r.requires_verification) {
          setDevOtp(r.dev_otp || null);
          setSuccess(r.message || "Verification code sent to email.");
          setStep("otp");
        } else {
          setSuccess("Login successful!");
          await signIn(r.token, r.user);
          router.replace(r.user.role === "driver" ? "/driver" : "/passenger");
        }
      }
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setErr(null);
    setSuccess(null);
    if (otp.trim().length !== 6) {
      setErr("Enter a valid 6-digit OTP");
      return;
    }
    setBusy(true);
    try {
      const r = await api.verifyOtp(email.trim(), otp.trim(), name.trim() || undefined, role);
      setSuccess("Account verified successfully!");
      await signIn(r.token, r.user);
      router.replace(r.user.role === "driver" ? "/driver" : "/passenger");
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchMode = () => {
    setErr(null);
    setSuccess(null);
    setMode(mode === "login" ? "register" : "login");
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }} testID="auth-screen">
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: spacing.xl, gap: spacing.md }} keyboardShouldPersistTaps="handled">
          <Pressable testID="auth-back" onPress={() => router.back()} hitSlop={10}>
            <Ionicons name="chevron-back" size={26} color={colors.onSurface} />
          </Pressable>
          
          <View style={{ marginBottom: spacing.xs }}>
            <Text style={s.h1}>{mode === "login" ? "Welcome Back" : "Create Account"}</Text>
            <Text style={s.sub}>
              {mode === "login"
                ? "Sign in with your email and password"
                : "Register to start booking rides instantly"}
            </Text>
          </View>

          {step === "form" && (
            <View style={s.roleRow}>
              {(["passenger", "driver"] as const).map((r) => (
                <Pressable
                  testID={`role-${r}`}
                  key={r}
                  onPress={() => setRole(r)}
                  style={[s.rolePill, role === r && s.rolePillActive]}
                >
                  <Ionicons
                    name={r === "passenger" ? "person" : "car"}
                    size={16}
                    color={role === r ? colors.onBrandSecondary : colors.onSurfaceSecondary}
                  />
                  <Text style={[s.roleTxt, role === r && s.roleTxtActive]}>
                    {r === "passenger" ? "Passenger" : "Driver"}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}

          {step === "form" ? (
            <>
              {mode === "register" && (
                <TextInput
                  testID="name-input"
                  value={name}
                  onChangeText={setName}
                  placeholder="Full Name"
                  placeholderTextColor={colors.muted}
                  style={s.input}
                />
              )}
              
              <TextInput
                testID="email-input"
                value={email}
                onChangeText={setEmail}
                placeholder="Email address (you@example.com)"
                placeholderTextColor={colors.muted}
                keyboardType="email-address"
                autoCapitalize="none"
                style={s.input}
              />

              {mode === "register" && (
                <TextInput
                  testID="phone-input"
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="Phone number"
                  placeholderTextColor={colors.muted}
                  keyboardType="phone-pad"
                  style={s.input}
                />
              )}

              <TextInput
                testID="password-input"
                value={password}
                onChangeText={setPassword}
                placeholder="Password (min 6 characters)"
                placeholderTextColor={colors.muted}
                secureTextEntry
                style={s.input}
              />

              <Pressable
                testID="send-otp-btn"
                onPress={handleFormSubmit}
                disabled={busy}
                style={[s.cta, busy && { opacity: 0.6 }]}
              >
                {busy ? (
                  <ActivityIndicator color={colors.onBrandSecondary} />
                ) : (
                  <Text style={s.ctaTxt}>{mode === "login" ? "Sign In" : "Register & Verify"}</Text>
                )}
              </Pressable>

              <Pressable onPress={handleSwitchMode} style={s.toggleRow}>
                <Text style={s.toggleTxt}>
                  {mode === "login" ? "Don't have an account? " : "Already have an account? "}
                  <Text style={s.toggleLink}>{mode === "login" ? "Register" : "Login"}</Text>
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              {devOtp && (
                <View testID="dev-otp" style={s.devBox}>
                  <Ionicons name="information-circle" size={18} color={colors.info} />
                  <Text style={s.devTxt}>
                    Dev mode OTP: <Text style={{ fontWeight: "800" }}>{devOtp}</Text>
                  </Text>
                </View>
              )}
              <TextInput
                testID="otp-input"
                value={otp}
                onChangeText={setOtp}
                placeholder="6-digit code"
                placeholderTextColor={colors.muted}
                keyboardType="number-pad"
                maxLength={6}
                style={[s.input, { fontSize: 22, letterSpacing: 8, textAlign: "center" }]}
              />
              <Pressable
                testID="verify-otp-btn"
                onPress={verify}
                disabled={busy}
                style={[s.cta, busy && { opacity: 0.6 }]}
              >
                {busy ? (
                  <ActivityIndicator color={colors.onBrandSecondary} />
                ) : (
                  <Text style={s.ctaTxt}>Verify & continue</Text>
                )}
              </Pressable>
              
              <Pressable testID="resend-otp-btn" onPress={() => setStep("form")}>
                <Text style={s.link}>Go Back / Edit Details</Text>
              </Pressable>
            </>
          )}

          {success && <Text style={s.success}>{success}</Text>}
          {err && <Text testID="auth-error" style={s.err}>{err}</Text>}

          <Text style={s.foot}>Google Sign-In: connect a Google OAuth client to enable.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  h1: { fontSize: 28, fontWeight: "800", color: colors.onSurface },
  sub: { color: colors.muted, marginTop: 4 },
  roleRow: { flexDirection: "row", backgroundColor: colors.surfaceSecondary, padding: 4, borderRadius: radius.pill, gap: 4 },
  rolePill: { flex: 1, paddingVertical: 12, borderRadius: radius.pill, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  rolePillActive: { backgroundColor: colors.brand },
  roleTxt: { color: colors.onSurfaceSecondary, fontWeight: "600" },
  roleTxtActive: { color: colors.onBrandSecondary },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 14, fontSize: 16, color: colors.onSurface },
  cta: { backgroundColor: colors.brand, padding: 16, borderRadius: radius.pill, alignItems: "center" },
  ctaTxt: { color: colors.onBrandSecondary, fontWeight: "800", fontSize: 16 },
  link: { color: colors.info, textAlign: "center", padding: 8 },
  err: { color: colors.error, textAlign: "center" },
  success: { color: "#22C55E", textAlign: "center", fontWeight: "600" },
  devBox: { flexDirection: "row", gap: 8, backgroundColor: "#EFF6FF", padding: 12, borderRadius: radius.md, alignItems: "center" },
  devTxt: { color: colors.onSurface },
  toggleRow: { flexDirection: "row", justifyContent: "center", marginTop: 8 },
  toggleTxt: { color: colors.muted, fontSize: 14 },
  toggleLink: { color: colors.info, fontWeight: "700" },
  foot: { color: colors.muted, textAlign: "center", fontSize: 12, marginTop: spacing.xl },
});
