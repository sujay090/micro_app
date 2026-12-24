import { useCallback, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiError, agentMemberApi } from "../../api/client";
import type { MemberRecord } from "../../api/types";
import { useAuth } from "../../providers/AuthProvider";
import { Avatar, PageHeader, StatusBadge } from "../../components/Workspace";
import { colors, pageContent, panel } from "../../theme";

function MemberRow({ label, value }: { label: string; value?: string | null }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value?.trim() || "—"}</Text>
    </View>
  );
}

export default function MemberDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, expireSession } = useAuth();
  const [member, setMember] = useState<MemberRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const response = await agentMemberApi.get(id);
      setMember(response.member);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        expireSession();
        router.replace("/");
      } else {
        setError(reason instanceof Error ? reason.message : "Could not load this member.");
      }
    } finally {
      setLoading(false);
    }
  }, [id, expireSession]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  if (!user?.permissions.includes("members.read")) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}><Text style={styles.title}>Permission required</Text></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <PageHeader title="Member profile" back="Members" />
        {loading && !member ? <ActivityIndicator color={colors.primary} style={styles.loading} /> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {member ? (
          <>
            <View style={styles.identity}>
              <Avatar name={`${member.first_name} ${member.last_name}`} />
              <View style={styles.main}>
                <Text style={styles.title}>{member.first_name} {member.last_name}</Text>
                <Text style={styles.memberNumber}>{member.member_number}</Text>
              </View>
              <StatusBadge status={member.status} />
            </View>
            <Text style={styles.section}>Personal details</Text>
            <View style={styles.card}>
              <MemberRow label="Mobile" value={member.mobile_number} />
              <MemberRow label="Alternate mobile" value={member.alternate_mobile_number} />
              <MemberRow label="Email" value={member.email} />
              <MemberRow label="Date of birth" value={member.date_of_birth} />
              <MemberRow label="Gender" value={member.gender} />
              <MemberRow label="Marital status" value={member.marital_status} />
              <MemberRow label="Father / husband" value={member.father_or_husband_name} />
              <MemberRow label="Aadhaar" value={member.identity_proof_number_masked} />
              <MemberRow label="PAN" value={member.pan_masked} />
            </View>
            <Text style={styles.section}>Registration &amp; KYC</Text>
            <View style={styles.card}>
              <MemberRow label="Branch" value={member.branch_name} />
              <MemberRow label="Registration date" value={member.registration_date} />
              <MemberRow label="Registration status" value={member.registration_status} />
              <MemberRow label="KYC status" value={member.kyc_status} />
              <MemberRow label="Address" value={member.present_address} />
              <MemberRow label="Registered by" value={member.registered_by_employee_name} />
            </View>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.page },
  content: pageContent,
  identity: { ...panel, flexDirection: "row", gap: 10, alignItems: "center" },
  main: { flex: 1 },
  title: { color: colors.ink, fontSize: 18, fontWeight: "800" },
  memberNumber: { color: colors.muted, fontSize: 13, marginTop: 5 },
  section: { color: colors.ink, fontWeight: "800", fontSize: 18, marginTop: 22, marginBottom: 10 },
  card: { ...panel, paddingVertical: 8 },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 12 },
  label: { color: colors.muted, fontSize: 14, flex: 1 },
  value: { color: colors.ink, fontSize: 14, fontWeight: "600", flex: 1.4, textAlign: "right" },
  loading: { marginTop: 30 },
  error: { color: colors.danger, backgroundColor: colors.dangerBg, borderRadius: 12, padding: 12, marginVertical: 10 },
});
