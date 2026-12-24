import { useState, type ReactNode } from "react";
import { Image, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import { ArrowLeft, ArrowRight, Search, X } from "lucide-react-native";
import { router } from "expo-router";
import { ProfileAvatar } from "./ProfileAvatar";
import { colors } from "../theme";

export function AccountHeader({ name, role }: {
  name: string;
  role: "Member" | "Agent";
}) {
  return (
    <View style={styles.header}>
      <Image source={require("../../assets/dtd-logo.jpeg")} style={styles.logo} />
      <View style={styles.copy}>
        <Text style={styles.role}>{role === "Member" ? "MEMBER PORTAL" : "AGENT WORKSPACE"}</Text>
        <Text style={styles.greeting} numberOfLines={1}>Hello, {name.trim().split(/\s+/)[0] || role}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Open my profile" onPress={() => router.push("/profile")}
        style={({ pressed }) => pressed && styles.pressed}>
        <ProfileAvatar name={name} />
      </Pressable>
    </View>
  );
}

export function PageHeader({ title, back = "Agent workspace", children }: {
  title: string;
  back?: string;
  children?: ReactNode;
}) {
  return (
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Back to ${back}`} onPress={() => router.back()}
        style={({ pressed }) => [styles.circle, pressed && styles.pressed]}>
        <ArrowLeft size={21} color={colors.ink} />
      </Pressable>
      <Text style={[styles.greeting, styles.copy]}>{title}</Text>
      {children}
    </View>
  );
}

export function Overview({ label, value, caption }: { label: string; value: string; caption?: string }) {
  const { width } = useWindowDimensions();
  return (
    <View style={styles.overview}>
      <Image
        source={require("../../assets/village.jpg")}
        style={styles.overviewImage}
        resizeMode="stretch"
        accessible={false}
      />
      <View style={[styles.overviewContent, width < 380 && styles.compact]}>
        <Text style={styles.label}>{label}</Text>
        <Text adjustsFontSizeToFit numberOfLines={1} style={styles.value}>{value}</Text>
        {caption ? <Text style={styles.caption}>{caption}</Text> : null}
      </View>
    </View>
  );
}

const tints = [
  [colors.accent, colors.primary],
  [colors.successBg, colors.success],
  ["#F0EAFF", "#6942BC"],
  [colors.warningBg, colors.warning],
];

export function Avatar({ name }: { name: string }) {
  const words = name.trim().split(/\s+/);
  const initials = (words[0].slice(0, 1) + (words.length > 1 ? words[words.length - 1].slice(0, 1) : "")).toUpperCase();
  const [backgroundColor, color] = tints[(initials.charCodeAt(0) || 0) % tints.length];
  return (
    <View style={[styles.avatar, { backgroundColor }]}>
      <Text style={[styles.initials, { color }]}>{initials}</Text>
    </View>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const [backgroundColor, color] = /rejected|inactive|failed/i.test(status)
    ? [colors.dangerBg, colors.danger]
    : /pending|returned/i.test(status)
      ? [colors.warningBg, colors.warning]
      : /^(active|verified|disbursed|approved|paid)$/i.test(status)
        ? [colors.successBg, colors.success]
        : [colors.accent, colors.primaryDark];
  return (
    <View style={[styles.badge, { backgroundColor }]}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.status, { color }]}>{status}</Text>
    </View>
  );
}

export function SearchBox({ placeholder, label, onSearch }: {
  placeholder: string;
  label: string;
  onSearch: (value: string) => void;
}) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  const submit = () => onSearch(text.trim());
  return (
    <View style={[styles.search, focused && styles.focused]}>
      <Search size={19} color={colors.muted} />
      <TextInput accessibilityLabel={label} placeholder={placeholder} placeholderTextColor={colors.muted}
        value={text} onChangeText={setText} onSubmitEditing={submit} returnKeyType="search"
        autoCorrect={false} maxLength={100} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        style={styles.input} />
      {text ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={8}
          onPress={() => { setText(""); onSearch(""); }}>
          <X size={18} color={colors.muted} />
        </Pressable>
      ) : null}
      <Pressable accessibilityRole="button" accessibilityLabel="Search" onPress={submit} hitSlop={4}
        style={({ pressed }) => [styles.go, pressed && styles.pressed]}>
        <ArrowRight size={20} color="white" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", gap: 12, alignItems: "center", marginBottom: 18 },
  logo: { width: 49, height: 49, borderRadius: 25 },
  copy: { flex: 1 },
  role: { color: colors.primary, fontSize: 10, letterSpacing: 1.5, fontWeight: "800", marginBottom: 3 },
  greeting: { fontSize: 22, color: colors.ink, fontWeight: "800", letterSpacing: -0.6 },
  circle: { width: 46, height: 46, borderRadius: 23, backgroundColor: "white", borderWidth: 1, borderColor: colors.border, justifyContent: "center", alignItems: "center" },
  pressed: { opacity: 0.7 },
  overview: { backgroundColor: colors.midnight, borderRadius: 23, overflow: "hidden", boxShadow: "0 6px 13px rgba(17,41,118,0.16)" },
  overviewImage: { ...StyleSheet.absoluteFill, width: "100%", height: "100%" },
  // Keep padding off the image's parent so Android sizes it against the full card.
  overviewContent: { padding: 20, paddingRight: "35%", minHeight: 140, justifyContent: "center" },
  compact: { minHeight: 118, padding: 15, paddingRight: "32%" },
  label: { color: "#D8E5FF", fontWeight: "600", fontSize: 14 },
  value: { color: "white", fontSize: 36, fontWeight: "800", fontVariant: ["tabular-nums"], letterSpacing: -1, marginVertical: 6 },
  caption: { color: "#FFE19E", fontSize: 13, fontWeight: "600" },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  initials: { fontSize: 15, fontWeight: "700" },
  badge: { flexDirection: "row", alignItems: "center", gap: 5, paddingVertical: 5, paddingHorizontal: 9, borderRadius: 14, maxWidth: "100%" },
  dot: { width: 6, height: 6, borderRadius: 3 },
  status: { flexShrink: 1, fontSize: 12, fontWeight: "700", textTransform: "capitalize" },
  search: { flexDirection: "row", backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, alignItems: "center", gap: 10, paddingLeft: 14, paddingRight: 6, marginBottom: 14 },
  focused: { borderColor: colors.primary },
  input: { flex: 1, color: colors.ink, fontSize: 14, minHeight: 52, paddingHorizontal: 0 },
  go: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: colors.primary },
});
