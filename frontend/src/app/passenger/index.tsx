import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, StyleSheet, Pressable, TextInput, FlatList, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, spacing, radius, shadow } from "../../theme";
import { LeafletMap, MapHandle } from "../../LeafletMap";
import { api } from "../../api";
import { useAuth } from "../../auth";

const DEFAULT_CENTER = { lat: 9.9252, lng: 78.1198 }; // Madurai Default View

export default function PassengerHome() {
  const router = useRouter();
  const { user } = useAuth();
  const mapRef = useRef<MapHandle>(null);
  
  const [currentCenter, setCurrentCenter] = useState(DEFAULT_CENTER);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  // Manual location selection states
  const [currentLocation, setCurrentLocation] = useState<any | null>(null);
  const [homeLocation, setHomeLocation] = useState<any | null>(null);
  const [workLocation, setWorkLocation] = useState<any | null>(null);
  
  // Track search context: "booking", "current", "home", or "work"
  const [searchTarget, setSearchTarget] = useState<"booking" | "current" | "home" | "work">("booking");

  const loadDrivers = async () => {
    try {
      const list = await api.driversNearby(currentCenter.lat, currentCenter.lng);
      setDrivers(list);
    } catch {}
  };

  useEffect(() => {
    loadDrivers();
    const t = setInterval(loadDrivers, 4000);
    return () => clearInterval(t);
  }, [currentCenter]);

  useEffect(() => {
    if (!query.trim()) { setResults([]); return; }
    const t = setTimeout(async () => {
      setSearching(true);
      try { setResults(await api.mapsSearch(query)); } catch {} finally { setSearching(false); }
    }, 400);
    return () => clearTimeout(t);
  }, [query]);

  const markers = useMemo(() => {
    return drivers.map((d) => ({
      id: d.id, lat: d.current_lat, lng: d.current_lng,
      emoji: d.vehicle_category === "bike" ? "🛵" : d.vehicle_category === "auto" ? "🛺" : "🚗",
    }));
  }, [drivers]);

  const pick = (r: any) => {
    const selectedCoords = { lat: Number(r.lat), lng: Number(r.lng) };
    
    setSearchOpen(false);
    setQuery("");
    setResults([]);

    if (searchTarget === "current") {
      setCurrentLocation({ name: r.name, address: r.address, ...selectedCoords });
      setCurrentCenter(selectedCoords);
      mapRef.current?.setCenter(selectedCoords.lat, selectedCoords.lng, 14);
      return;
    }

    if (searchTarget === "home") {
      setHomeLocation({ name: r.name, address: r.address, ...selectedCoords });
      setCurrentCenter(selectedCoords);
      mapRef.current?.setCenter(selectedCoords.lat, selectedCoords.lng, 14);
      return;
    }

    if (searchTarget === "work") {
      setWorkLocation({ name: r.name, address: r.address, ...selectedCoords });
      setCurrentCenter(selectedCoords);
      mapRef.current?.setCenter(selectedCoords.lat, selectedCoords.lng, 14);
      return;
    }

    // Route prediction using your explicitly set Current Location
    const pickupLat = currentLocation ? String(currentLocation.lat) : String(currentCenter.lat);
    const pickupLng = currentLocation ? String(currentLocation.lng) : String(currentCenter.lng);

    router.push({
      pathname: "/passenger/book",
      params: { 
        pickup_lat: pickupLat, 
        pickup_lng: pickupLng,
        drop_lat: String(r.lat), 
        drop_lng: String(r.lng), 
        drop_address: r.address, 
        drop_name: r.name 
      },
    });
  };

  // Simplified to always ask for a new address on every single click
  const handleQuickPress = (type: "current" | "home" | "work") => {
    setSearchTarget(type);
    setSearchOpen(true);
  };

  return (
    <View style={{ flex: 1 }} testID="passenger-home">
      <LeafletMap ref={mapRef} center={currentCenter} zoom={14} markers={markers} />

      <SafeAreaView edges={["top"]} style={styles.topWrap} pointerEvents="box-none">
        <View style={styles.topRow}>
          <Pressable testID="profile-fab" onPress={() => router.push("/passenger/profile")} style={[styles.avatarFab, shadow.floating]}>
            <Text style={styles.avatarText}>{(user?.name || "U").slice(0, 1).toUpperCase()}</Text>
          </Pressable>
        </View>

        <Pressable testID="where-to-input" style={[styles.searchBox, shadow.floating]} onPress={() => { setSearchTarget("booking"); setSearchOpen(true); }}>
          <Ionicons name="search" size={20} color={colors.onSurfaceSecondary} />
          <Text style={styles.searchPlaceholder}>Where to?</Text>
        </Pressable>
      </SafeAreaView>

      <View style={[styles.bottomCard, shadow.card]}>
        <View style={styles.handle} />
        <Text style={styles.greet}>Hello, {user?.name?.split(" ")[0]} 👋</Text>
        <Text style={styles.subtle}>{drivers.length} drivers nearby</Text>
        
        <View style={styles.quickRow}>
          <Pressable style={styles.quick} onPress={() => handleQuickPress("current")}>
            <Ionicons name="location" size={16} color={currentLocation ? colors.brand : colors.onSurface} />
            <View style={{ flex: 1 }}>
              <Text style={styles.quickTxt}>Current</Text>
              <Text style={styles.quickSubtxt} numberOfLines={1}>
                {currentLocation ? currentLocation.name : "Setup location"}
              </Text>
            </View>
          </Pressable>

          <Pressable style={styles.quick} onPress={() => handleQuickPress("home")}>
            <Ionicons name="home" size={16} color={homeLocation ? colors.brand : colors.onSurface} />
            <View style={{ flex: 1 }}>
              <Text style={styles.quickTxt}>Home</Text>
              <Text style={styles.quickSubtxt} numberOfLines={1}>
                {homeLocation ? homeLocation.name : "Setup address"}
              </Text>
            </View>
          </Pressable>

          <Pressable style={styles.quick} onPress={() => handleQuickPress("work")}>
            <Ionicons name="briefcase" size={16} color={workLocation ? colors.brand : colors.onSurface} />
            <View style={{ flex: 1 }}>
              <Text style={styles.quickTxt}>Work</Text>
              <Text style={styles.quickSubtxt} numberOfLines={1}>
                {workLocation ? workLocation.name : "Setup address"}
              </Text>
            </View>
          </Pressable>
        </View>
        
        <Pressable testID="open-search-btn" style={styles.cta} onPress={() => { setSearchTarget("booking"); setSearchOpen(true); }}>
          <Text style={styles.ctaTxt}>Book a ride</Text>
          <Ionicons name="arrow-forward" size={18} color={colors.onBrandSecondary} />
        </Pressable>
      </View>

      {searchOpen && (
        <SafeAreaView style={styles.searchOverlay} edges={["top", "bottom"]}>
          <View style={{ padding: spacing.lg, flex: 1 }}>
            <View style={styles.searchInputRow}>
              <Pressable testID="search-close" onPress={() => setSearchOpen(false)} hitSlop={10}>
                <Ionicons name="chevron-back" size={26} color={colors.onSurface} />
              </Pressable>
              <TextInput
                testID="search-input"
                autoFocus
                value={query}
                onChangeText={setQuery}
                placeholder={
                  searchTarget === "booking" ? "Search destination" : 
                  searchTarget === "current" ? "Enter current location" : `Enter your ${searchTarget} address`
                }
                placeholderTextColor={colors.muted}
                style={styles.searchInput}
              />
            </View>
            {searching && <ActivityIndicator color={colors.brand} style={{ marginTop: 12 }} />}
            <FlatList
              data={results}
              keyExtractor={(i, idx) => `${i.lat},${i.lng},${idx}`}
              ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: colors.divider }} />}
              ListEmptyComponent={!searching && query ? <Text style={{ color: colors.muted, marginTop: 12 }}>No results</Text> : null}
              renderItem={({ item }) => (
                <Pressable testID="search-result" style={styles.resultRow} onPress={() => pick(item)}>
                  <Ionicons name="location" size={22} color={colors.brand} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.resName}>{item.name}</Text>
                    <Text style={styles.resAddr} numberOfLines={1}>{item.address}</Text>
                  </View>
                </Pressable>
              )}
            />
          </View>
        </SafeAreaView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  topWrap: { position: "absolute", top: 0, left: 0, right: 0, padding: spacing.lg, gap: spacing.md },
  topRow: { flexDirection: "row", justifyContent: "flex-end" },
  avatarFab: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  avatarText: { fontWeight: "800", color: colors.onSurface },
  searchBox: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "rgba(255,255,255,0.92)", paddingHorizontal: 16, paddingVertical: 14, borderRadius: radius.lg },
  searchPlaceholder: { color: colors.onSurfaceSecondary, fontSize: 16, fontWeight: "600" },
  bottomCard: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: colors.surface, paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.xl, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.surfaceTertiary, marginBottom: spacing.md },
  greet: { fontSize: 18, fontWeight: "800", color: colors.onSurface, paddingHorizontal: spacing.sm },
  subtle: { color: colors.muted, marginTop: 2, paddingHorizontal: spacing.sm },
  quickRow: { flexDirection: "row", gap: 6, marginTop: spacing.md, width: "100%" },
  quick: { flex: 1, flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.surfaceSecondary, paddingHorizontal: 6, paddingVertical: 10, borderRadius: radius.md, minWidth: 0 },
  quickTxt: { fontWeight: "700", color: colors.onSurface, fontSize: 12 },
  quickSubtxt: { color: colors.muted, fontSize: 10, marginTop: 1 },
  cta: { marginTop: spacing.lg, backgroundColor: colors.brand, paddingVertical: 16, borderRadius: radius.pill, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  ctaTxt: { color: colors.onBrandSecondary, fontWeight: "800", fontSize: 16 },
  searchOverlay: { position: "absolute", inset: 0, backgroundColor: colors.surface },
  searchInputRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchInput: { flex: 1, fontSize: 18, color: colors.onSurface, paddingVertical: 10 },
  resultRow: { flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 14 },
  resName: { fontSize: 16, fontWeight: "700", color: colors.onSurface },
  resAddr: { color: colors.muted, fontSize: 12, marginTop: 2 },
});