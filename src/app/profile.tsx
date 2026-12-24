import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { BriefcaseBusiness, ContactRound, LogOut, MapPin, UserRound, type LucideIcon } from "lucide-react-native";
import { ApiError, authApi, memberPortalApi } from "../api/client";
import type { EmployeeUser, OwnProfile } from "../api/types";
import { PageHeader, StatusBadge } from "../components/Workspace";
import { ProfileAvatar } from "../components/ProfileAvatar";
import { ActionButton } from "../components/ActionButton";
import { formatDate } from "../format";
import { useAuth } from "../providers/AuthProvider";
import { colors, pageContent, panel } from "../theme";

type Detail = [string, string | null | undefined];

function Details({ title, icon: Icon, rows }: { title: string; icon: LucideIcon; rows: Detail[] }) {
  const fields = rows.filter(([, value]) => value?.trim());
  if (!fields.length) return null;
  return (
    <View style={styles.panel}>
      <View style={styles.heading}>
        <Icon size={20} color={colors.primary} />
        <Text style={styles.title}>{title}</Text>
      </View>
      {fields.map(([key, value], index) => (
        <View key={key} style={[styles.field, index > 0 && styles.separator]}>
          <Text style={styles.label}>{key}</Text>
          <Text selectable style={styles.value}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

function words(text?: string | null) {
  return text?.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

async function getProfile(user: EmployeeUser): Promise<OwnProfile> {
  try {
    return await authApi.profile();
  } catch (reason) {
    // Keep the existing member summary available while the server update rolls out.
    if (!(reason instanceof ApiError && reason.status === 404 && user.role === "member")) throw reason;
    const { profile } = await memberPortalApi.getDashboard();
    return {
      name: profile.name, role: "member", profile_number: profile.memberNumber,
      branch_name: profile.branch, email: profile.email, mobile_number: profile.mobileNumber,
      status: profile.registrationStatus, start_date: profile.registrationDate,
    };
  }
}

export default function ProfileScreen() {
  const { user, loading, logout, expireSession } = useAuth();
  const [profile, setProfile] = useState<OwnProfile | null>(null);
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [logoutError, setLogoutError] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.dismissTo("/");
      return;
    }
    let active = true;
    void getProfile(user).then((data) => {
      if (active) setProfile(data);
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 401) expireSession();
      else setFailed(true);
    });
    return () => { active = false; };
  }, [loading, user, retry, expireSession]);

  const handleLogout = async () => {
    if (leaving) return;
    setLeaving(true);
    setLogoutError(false);
    try {
      await logout();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) expireSession();
      else setLogoutError(true);
      setLeaving(false);
    }
  };

  if (!user) return null;
  const member = user.role === "member";
  const name = profile?.name || user.name;
  const location = [profile?.village_town, profile?.district, profile?.state, profile?.pin_code]
    .filter(Boolean).join(", ");

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={pageContent}>
        <PageHeader title="My profile" back="dashboard" />
        <View style={styles.identity}>
          <ProfileAvatar name={name} large />
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.role}>
            {member ? "Member" : "Agent / Staff"}{profile?.profile_number ? ` · ${profile.profile_number}` : ""}
          </Text>
          {profile?.status && <StatusBadge status={profile.status} />}
        </View>

        {!profile && !failed && <ActivityIndicator color={colors.primary} style={styles.loader} />}
        {failed && (
          <View style={styles.problem}>
            <Text accessibilityRole="alert" style={styles.error}>Couldn’t load full profile details.</Text>
            <Pressable accessibilityRole="button" hitSlop={10} onPress={() => { setFailed(false); setRetry(retry + 1); }}>
              <Text style={styles.retry}>Retry</Text>
            </Pressable>
          </View>
        )}
        <Details title="Contact" icon={ContactRound} rows={[
          ["Mobile", profile?.mobile_number],
          ["Alternate mobile", profile?.alternate_mobile_number],
          ["Email", profile?.email || user.email],
          ["Emergency contact", profile?.emergency_contact],
        ]} />
        {profile && (
          <>
            <Details title={member ? "Membership" : "Employment"} icon={BriefcaseBusiness} rows={[
              ["Branch", profile.branch_name || "Not assigned"],
              [member ? "Registered on" : "Joined on", profile.start_date && formatDate(profile.start_date)],
              ["Registration status", words(profile.registration_status)],
              ["Registered by", profile.registered_by],
              ["KYC status", words(profile.kyc_status)],
              ["Designation", profile.designation],
              ["Department", profile.department],
              ["Employment type", words(profile.employment_type)],
              ["Reporting manager", profile.reporting_manager],
              ["Probation period", profile.probation_period],
            ]} />
            <Details title="Personal details" icon={UserRound} rows={[
              ["Date of birth", profile.date_of_birth && formatDate(profile.date_of_birth)],
              ["Gender", words(profile.gender)],
              ["Father / husband", profile.father_or_husband_name],
              ["Marital status", words(profile.marital_status)],
              ["Occupation", profile.occupation],
            ]} />
            <Details title="Address" icon={MapPin} rows={[
              ["Current address", profile.present_address],
              ["Locality", location],
              ["Permanent address", profile.permanent_address],
            ]} />
          </>
        )}
      </ScrollView>
      <View style={styles.footer}>
        {logoutError && <Text accessibilityRole="alert" style={styles.error}>Couldn’t log out. Please try again.</Text>}
        <ActionButton icon={LogOut} label="Log out" busy={leaving} onPress={handleLogout} style={styles.logout} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.page },
  identity: { backgroundColor: colors.midnight, borderRadius: 22, alignItems: "center", gap: 8, padding: 20, marginBottom: 14 },
  name: { color: "white", fontSize: 23, fontWeight: "800", textAlign: "center" },
  role: { color: "#DAE6FF", fontSize: 14, textAlign: "center", fontWeight: "600" },
  loader: { padding: 20 },
  panel: { ...panel, paddingBottom: 6, marginBottom: 12 },
  heading: { flexDirection: "row", gap: 9, alignItems: "center", marginBottom: 5 },
  title: { color: colors.ink, fontSize: 17, fontWeight: "800" },
  field: { flexDirection: "row", gap: 12, paddingVertical: 12, alignItems: "flex-start" },
  separator: { borderTopWidth: 1, borderColor: colors.border },
  label: { flex: 1, color: colors.muted, fontSize: 14, lineHeight: 20 },
  value: { flex: 1.5, color: colors.ink, fontSize: 14, lineHeight: 20, fontWeight: "600", textAlign: "right" },
  problem: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10, padding: 12, marginBottom: 12 },
  error: { color: colors.danger, flexShrink: 1, fontSize: 14 },
  retry: { color: colors.primary, fontSize: 14, fontWeight: "700" },
  footer: { ...pageContent, paddingBottom: 12, paddingTop: 12, gap: 10, borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  logout: { backgroundColor: colors.danger, shadowColor: colors.danger },
});
