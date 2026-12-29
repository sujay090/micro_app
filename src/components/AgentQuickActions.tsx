import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { FilePlus2, UsersRound, UserRoundPlus, Wallet } from "lucide-react-native";
import { canSubmitEmi } from "../api/emi";
import type { EmployeeUser } from "../api/types";
import { colors, panel } from "../theme";

const shortcuts = [
  { label: "Add member", path: "/member/register", icon: UserRoundPlus, color: colors.primary, tint: colors.accent, requires: ["members.create"] },
  { label: "Members", path: "/members", icon: UsersRound, color: colors.success, tint: colors.successBg, requires: ["members.read"] },
  { label: "New loan", path: "/loan/new", icon: FilePlus2, color: "#AD5600", tint: colors.warningBg, requires: ["members.read", "personal_loans.create"] },
] as const;

export function AgentQuickActions({ user }: { user: EmployeeUser }) {
  const actions = [
    ...shortcuts.filter(({ requires }) => requires.every((permission) => user.permissions.includes(permission))),
    ...(canSubmitEmi(user) ? [{
      label: "EMI repayment", path: "/emi-repayment" as const, icon: Wallet, color: "#6942BC", tint: "#F0EAFF",
    }] : []),
  ];
  if (!actions.length) {
    if (user.permissions.includes("personal_loans.read") && !user.permissions.includes("personal_loans.create")) return null;
    return (
      <Text style={styles.notice}>
        {user.permissions.includes("personal_loans.create")
          ? "Ask your administrator for member access to create loan applications."
          : "Ask your administrator for access to members or loans."}
      </Text>
    );
  }

  return (
    <View style={styles.section}>
      <Text style={styles.title}>Quick actions</Text>
      <View style={styles.row}>
        {actions.map(({ label, icon: Icon, path, tint, color }) => (
          <Pressable key={path} accessibilityRole="button" onPress={() => router.push(path)}
            style={({ pressed }) => [styles.action, actions.length === 4 && styles.half, actions.length === 1 && styles.single, pressed && styles.pressed]}>
            <View style={[styles.icon, { backgroundColor: tint }]}>
              <Icon size={23} color={color} />
            </View>
            <Text style={styles.label}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 23, gap: 12 },
  title: { color: colors.ink, fontSize: 19, fontWeight: "800", letterSpacing: -0.4 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  action: { ...panel, paddingVertical: 13, paddingHorizontal: 4, flexGrow: 1, flexBasis: 0, gap: 9, alignItems: "center", borderRadius: 17 },
  half: { flexBasis: "46%" },
  single: { flexDirection: "row", paddingHorizontal: 14 },
  pressed: { backgroundColor: colors.accent, transform: [{ scale: 0.97 }] },
  icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 15 },
  label: { maxWidth: "100%", flexShrink: 1, color: colors.ink, fontSize: 13, fontWeight: "700", textAlign: "center" },
  notice: { ...panel, color: colors.muted, lineHeight: 20, marginTop: 18 },
});
