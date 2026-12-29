import { useCallback, useRef, useState } from "react";
import {
  BackHandler, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View, useWindowDimensions,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { ArrowLeft, ArrowRight, BriefcaseBusiness, Eye, EyeOff, LockKeyhole, Phone, ShieldCheck, UserRound } from "lucide-react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { ActionButton } from "./ActionButton";
import { useAuth } from "../providers/AuthProvider";
import { colors, panel } from "../theme";

const accounts = {
  member: { title: "Member", description: "View loans and make payments", icon: UserRound },
  agent: { title: "Agent / Staff", description: "Manage members and applications", icon: BriefcaseBusiness },
};
type Account = keyof typeof accounts;

export function LoginScreen() {
  const { initialError, loginAgent, loginMember } = useAuth();
  const [mode, setMode] = useState<Account | null>(null);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [focused, setFocused] = useState<"phone" | "password" | null>(null);
  const passwordRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const available = height - insets.top - insets.bottom;
  const compact = available < 650 || width < 350 || fontScale > 1.15;
  // Bundled images on Android supply their own height unless explicitly overridden.
  const artHeight = Math.max(0, Math.min(
    mode ? 160 : 256,
    width / (mode ? 2.25 : 1.5),
    available - (mode ? 510 : compact ? 364 : 432) * Math.max(1, fontScale),
  ));

  const reset = useCallback(() => {
    setMode(null);
    setIdentifier("");
    setPassword("");
    setShowPassword(false);
    setError(null);
    setFocused(null);
  }, []);

  useFocusEffect(useCallback(() => {
    if (!mode) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!busy) reset();
      return true;
    });
    return () => subscription.remove();
  }, [mode, busy, reset]));

  const signIn = async () => {
    if (busy || !mode) return;
    if (!identifier.trim() || !password || (mode === "member" && identifier.replace(/\D/g, "").length < 8)) {
      setError(mode === "agent" ? "Enter your employee ID, work email or mobile number and password."
        : "Enter your registered mobile number and password.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const login = mode === "agent" ? loginAgent : loginMember;
      await login(identifier.trim(), password);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView key={mode ?? "choose"} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={[styles.brand, compact && styles.smallBrand]}>
            {mode ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Choose account type"
                disabled={busy} onPress={reset} style={styles.back}>
                <ArrowLeft size={22} color={colors.ink} />
              </Pressable>
            ) : null}
            <Image source={require("../../assets/dtd-logo.jpeg")} style={styles.logo} />
            <View>
              <Text style={styles.name}>Door to Door</Text>
              <Text style={styles.caption}>MICRO FINANCE</Text>
            </View>
          </View>
          {artHeight >= 120 && (
            <Image source={require("../../assets/community.jpg")} accessible={false}
              resizeMode="cover" style={[styles.art, { height: artHeight }]} />
          )}
          <View style={[styles.sheet, artHeight >= 120 && styles.overlap, compact && styles.smallSheet]}>
            <Text style={styles.title}>{mode ? (mode === "member" ? "Member sign in" : "Agent sign in") : "Welcome to DTD"}</Text>
            <Text style={[styles.subtitle, compact && styles.smallSubtitle]}>
              {!mode ? "Choose your account to sign in." : mode === "member"
                ? "Use your registered mobile number and the password from your agent."
                : "Use your employee ID, work email or registered mobile number."}
            </Text>
            {!mode ? (["member", "agent"] as const).map((key) => {
              const { icon: Icon, title, description } = accounts[key];
              const agent = key === "agent";
              return (
                <Pressable key={key} accessibilityRole="button"
                  onPress={() => { setMode(key); setError(null); }}
                  style={({ pressed }) => [styles.card, compact && styles.smallCard, pressed && styles.pressed]}>
                  <View style={[styles.badge, agent && styles.gold]}>
                    <Icon size={25} color={agent ? "#AD5600" : colors.primary} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.account}>{title}</Text>
                    {available / fontScale >= 480 && <Text style={styles.description}>{description}</Text>}
                  </View>
                  <ArrowRight size={20} color={colors.primary} />
                </Pressable>
              );
            }) : (
              <>
                <Text style={styles.label}>{mode === "agent" ? "Employee ID, email or mobile" : "Mobile number"}</Text>
                <View style={[styles.field, focused === "phone" && styles.focus]}>
                  {mode === "agent" ? <UserRound size={18} color={colors.muted} /> : <Phone size={18} color={colors.muted} />}
                  <TextInput accessibilityLabel={mode === "agent" ? "Employee ID, email or mobile" : "Registered mobile number"}
                    autoComplete={mode === "agent" ? "username" : "tel"} autoCapitalize="none" autoCorrect={false}
                    keyboardType={mode === "agent" ? "default" : "phone-pad"} maxLength={mode === "agent" ? 255 : 20}
                    placeholder={mode === "agent" ? "EMP-000001, email or mobile" : "+91 98765 43210"}
                    placeholderTextColor={colors.muted} style={styles.input} value={identifier}
                    onChangeText={setIdentifier} returnKeyType="next" onSubmitEditing={() => passwordRef.current?.focus()}
                    onFocus={() => setFocused("phone")} onBlur={() => setFocused(null)} />
                </View>
                <Text style={styles.label}>Password</Text>
                <View style={[styles.field, focused === "password" && styles.focus]}>
                  <LockKeyhole size={18} color={colors.muted} />
                  <TextInput ref={passwordRef} accessibilityLabel="Password" autoCapitalize="none"
                    autoComplete="password" autoCorrect={false} placeholder="Enter your password"
                    placeholderTextColor={colors.muted} secureTextEntry={!showPassword}
                    style={styles.input} value={password} onChangeText={setPassword}
                    onSubmitEditing={signIn} returnKeyType="go"
                    onFocus={() => setFocused("password")} onBlur={() => setFocused(null)} />
                  <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                    onPress={() => setShowPassword(!showPassword)} hitSlop={12}>
                    {showPassword ? <EyeOff size={20} color={colors.muted} /> : <Eye size={20} color={colors.muted} />}
                  </Pressable>
                </View>
                <ActionButton label="Sign in" icon={ArrowRight} busy={busy} onPress={signIn} style={styles.submit} />
                <Pressable accessibilityRole="button" disabled={busy} onPress={reset} style={styles.switch}>
                  <Text style={styles.switchText}>Switch account type</Text>
                </Pressable>
              </>
            )}
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          </View>
          <View style={styles.footer}>
            <ShieldCheck size={17} color={colors.success} />
            <Text style={styles.footerText}>Keep your password private</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "white" },
  flex: { flex: 1 },
  content: { flexGrow: 1, width: "100%", maxWidth: 560, alignSelf: "center" },
  brand: { flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: 16, gap: 10 },
  back: { position: "absolute", left: 12, padding: 12 },
  logo: { width: 46, height: 46, borderRadius: 23 },
  name: { fontSize: 21, letterSpacing: -0.6, color: colors.midnight, fontWeight: "900" },
  caption: { color: colors.primary, letterSpacing: 2.2, fontSize: 10, fontWeight: "800", marginTop: 2 },
  art: { width: "100%", backgroundColor: colors.accent },
  overlap: { marginTop: -24 },
  smallBrand: { paddingVertical: 10 },
  smallSheet: { paddingHorizontal: 16, paddingTop: 18 },
  smallSubtitle: { marginBottom: 15 },
  smallCard: { minHeight: 80, padding: 12, marginBottom: 10, gap: 10 },
  sheet: { borderTopLeftRadius: 30, borderTopRightRadius: 30, backgroundColor: "white", paddingHorizontal: 22, paddingTop: 27 },
  title: { fontSize: 30, letterSpacing: -0.9, fontWeight: "800", color: colors.ink },
  subtitle: { fontSize: 15, lineHeight: 22, color: colors.muted, marginTop: 6, marginBottom: 22 },
  card: { ...panel, flexDirection: "row", alignItems: "center", minHeight: 94, gap: 13, marginBottom: 14 },
  pressed: { backgroundColor: colors.page, transform: [{ scale: 0.98 }] },
  badge: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: colors.accent },
  gold: { backgroundColor: colors.warningBg },
  account: { fontSize: 18, color: colors.ink, fontWeight: "800" },
  description: { color: colors.muted, fontSize: 13, marginTop: 4, lineHeight: 18 },
  label: { color: colors.ink, fontSize: 14, fontWeight: "700", marginBottom: 7 },
  field: { flexDirection: "row", alignItems: "center", paddingHorizontal: 15, gap: 12, borderRadius: 15, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.page, marginBottom: 17 },
  focus: { borderColor: colors.primary, backgroundColor: "white" },
  input: { flex: 1, minHeight: 54, color: colors.ink, fontSize: 16 },
  submit: { marginTop: 5 },
  switch: { paddingVertical: 16, alignSelf: "center" },
  switchText: { color: colors.primary, fontWeight: "700", fontSize: 14 },
  error: { color: colors.danger, backgroundColor: colors.dangerBg, borderRadius: 12, padding: 12, lineHeight: 19 },
  footer: { marginTop: "auto", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingVertical: 22 },
  footerText: { fontSize: 13, color: colors.muted },
});
