import React, { useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ActivityIndicator,
  Platform,
} from "react-native";
import { useAuth } from "./../auth";
import { api } from "./../api";
import { colors, spacing, radius } from "./../theme";

export default function Onboarding() {
  const { user } = useAuth();
  const { signIn } = useAuth();
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<"passenger" | "driver">("passenger");

  const [step, setStep] = useState<"email" | "otp">("email");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  React.useEffect(() => {
  if (user) {
    // If the context update establishes a user session, manually make sure your navigation routing 
    // redirects to your main map screen layout (e.g., if using Expo Router/React Navigation)
    console.log("User successfully authenticated session:", user);
  }
}, [user]);

  const handleRequestOtp = async () => {
    setErrorMessage(null);
    if (!email.trim() || !email.includes("@")) {
      setErrorMessage("Please enter a valid email address.");
      return;
    }

    setLoading(true);
    try {
      const res = await api.requestOtp(email.trim().toLowerCase());
      
      // Since backend returns dev_otp in development mode, helpfully pre-fill or alert it!
      if (res && res.dev_otp) {
        if (Platform.OS === "web") {
          alert(`[Dev Mode] Your verification OTP is: ${res.dev_otp}`);
        }
        setOtp(res.dev_otp);
      }
      
      setStep("otp");
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to connect to backend server.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e?: any) => {
    if (e && e.preventDefault) e.preventDefault(); // Stop any browser forms from refreshing the webpage!
    if (loading) return;
    setErrorMessage(null);
    if (!otp.trim()) {
      setErrorMessage("Please enter your verification code.");
      return;
    }

    setLoading(true);
    try {
      const fallbackName = email.split("@")[0];
      const response = await api.verifyOtp(
        email.trim().toLowerCase(),
        otp.trim(),
        name.trim() || fallbackName,
        role
      );

      if (response && response.token && response.user) {
        // Clear any leftover UI error messages before logging in
        setErrorMessage(null); 
        await signIn(response.token, response.user);
        
        // Instead of a blocking alert modal which disrupts thread timing on Web, use a log
        console.log("Login verified successfully!");
      } else {
        throw new Error("Invalid response structural format from server.");
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Invalid OTP verification code.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.header}>
          <Text style={styles.title}>RideGo Taxi</Text>
          <Text style={styles.subtitle}>
            {step === "email" ? "Enter your email address" : "Verify your account authentication"}
          </Text>
        </View>

        {errorMessage && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        )}

        {step === "email" ? (
          <View style={styles.form}>
            <Text style={styles.label}>Email Address</Text>
            <TextInput
              style={styles.input}
              placeholder="name@example.com"
              placeholderTextColor={colors.muted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              value={email}
              onChangeText={setEmail}
              editable={!loading}
            />

            <TouchableOpacity
              style={[styles.primaryButton, loading && styles.disabledButton]}
              onPress={handleRequestOtp}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color={colors.onBrandPrimary} />
              ) : (
                <Text style={styles.primaryButtonText}>Continue</Text>
              )}
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.form}>
            <Text style={styles.label}>Verification Code (OTP)</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter 6-Digit OTP"
              placeholderTextColor={colors.muted}
              keyboardType="number-pad"
              value={otp}
              onChangeText={setOtp}
              editable={!loading}
            />

            <Text style={styles.label}>Full Name</Text>
            <TextInput
              style={styles.input}
              placeholder="John Doe"
              placeholderTextColor={colors.muted}
              value={name}
              onChangeText={setName}
              editable={!loading}
            />

            <Text style={styles.label}>Register Profile Type</Text>
            <View style={styles.roleContainer}>
              <TouchableOpacity
                style={[styles.roleButton, role === "passenger" && styles.roleButtonActive]}
                onPress={() => setRole("passenger")}
                disabled={loading}
              >
                <Text style={[styles.roleText, role === "passenger" && styles.roleTextActive]}>
                  Passenger
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.roleButton, role === "driver" && styles.roleButtonActive]}
                onPress={() => setRole("driver")}
                disabled={loading}
              >
                <Text style={[styles.roleText, role === "driver" && styles.roleTextActive]}>
                  Driver
                </Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.primaryButton, loading && styles.disabledButton]}
              onPress={handleVerifyOtp}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color={colors.onBrandPrimary} />
              ) : (
                <Text style={styles.primaryButtonText}>Verify & Login</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() => {
                setErrorMessage(null);
                setStep("email");
              }}
              disabled={loading}
            >
              <Text style={styles.secondaryButtonText}>Back to change email</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surfaceSecondary,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    padding: spacing.xl,
    borderRadius: radius.lg,
    width: "100%",
    maxWidth: 420,
    borderWidth: 1,
    borderColor: colors.border,
  },
  header: {
    marginBottom: spacing.xl,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    color: colors.onSurface,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 14,
    color: colors.muted,
    textAlign: "center",
    marginTop: spacing.xs,
  },
  errorBox: {
    backgroundColor: "#FEE2E2",
    borderWidth: 1,
    borderColor: colors.error,
    padding: spacing.md,
    borderRadius: radius.md,
    marginBottom: spacing.md,
  },
  errorText: {
    color: colors.error,
    fontSize: 14,
    fontWeight: "500",
    textAlign: "center",
  },
  form: {
    width: "100%",
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.onSurfaceSecondary,
    marginBottom: spacing.xs,
    marginTop: spacing.sm,
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 16,
    color: colors.onSurface,
    backgroundColor: colors.surface,
    marginBottom: spacing.sm,
  },
  roleContainer: {
    flexDirection: "row",
    gap: spacing.sm,
    marginVertical: spacing.sm,
  },
  roleButton: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.surface,
  },
  roleButtonActive: {
    borderColor: colors.brand,
    backgroundColor: colors.brandTertiary,
  },
  roleText: {
    fontSize: 14,
    color: colors.muted,
    fontWeight: "500",
  },
  roleTextActive: {
    color: colors.onBrandTertiary,
    fontWeight: "700",
  },
  primaryButton: {
    height: 48,
    backgroundColor: colors.brand,
    borderRadius: radius.md,
    justifyContent: "center",
    alignItems: "center",
    marginTop: spacing.md,
  },
  disabledButton: {
    opacity: 0.5,
  },
  primaryButtonText: {
    color: colors.onBrandSecondary,
    fontSize: 16,
    fontWeight: "700",
  },
  secondaryButton: {
    marginTop: spacing.md,
    alignItems: "center",
  },
  secondaryButtonText: {
    color: colors.muted,
    fontSize: 14,
    textDecorationLine: "underline",
  },
});