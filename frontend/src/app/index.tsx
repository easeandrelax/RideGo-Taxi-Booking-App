import { Redirect, useSegments } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useAuth } from "./../auth";
import { colors } from "./../theme";

export default function Index() {
  const { user, loading } = useAuth();
  const segments = useSegments();
  console.log("LOOP DEBUG:", { role: user?.role, segments });
  if (loading) {
    return (
      <View style={styles.center} testID="boot-loader">
        <ActivityIndicator size="large" color={colors.brand} />
      </View>
    );
  }

  if (!user) {
    return <Redirect href="/onboarding" />;
  }

  // Typecasting currentGroup strictly as a string to eliminate the TypeScript red lines
  const currentGroup = (segments[0] as string) || "";

  if (user.role === "driver") {
    if (currentGroup === "(driver)" || currentGroup === "driver") {
      return null;
    }
    return <Redirect href="/driver" />;
  }

  if (currentGroup === "(passenger)" || currentGroup === "passenger") {
    return null;
  }
  
  return <Redirect href="/passenger" />;
}

const styles = StyleSheet.create({
  center: { 
    flex: 1, 
    justifyContent: "center", 
    alignItems: "center", 
    backgroundColor: colors.surface 
  },
});