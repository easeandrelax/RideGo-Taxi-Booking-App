import { useFonts } from "expo-font";
import { Ionicons } from "@expo/vector-icons";

export function useIconFonts() {
  return useFonts(Ionicons.font);
}