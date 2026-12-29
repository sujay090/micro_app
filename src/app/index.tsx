import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, FlatList, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Check, ChevronRight, CirclePlay, FileSearch, ListFilter, X } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ActionButton } from "../components/ActionButton";
import { ApiError, loanAgentApi } from "../api/client";
import type { AgentApplicationPage, AgentApplicationSummary, ApplicationStatus } from "../api/types";
import { useAuth } from "../providers/AuthProvider";
import { MemberDashboard } from "../components/MemberDashboard";
import { LoginScreen } from "../components/LoginScreen";
import { AgentQuickActions } from "../components/AgentQuickActions";
import { AccountHeader, Avatar, Overview, SearchBox, StatusBadge } from "../components/Workspace";
import { currency, formatDate } from "../format";
import { colors, pageContent, panel } from "../theme";

const filters: (ApplicationStatus | undefined)[] = [
  undefined, "Draft", "Pending Verification", "Pending Approval", "Approved",
  "Pending Disbursement", "Disbursed", "Rejected", "Disbursement Rejected", "Returned for Correction",
];

function StatusFilter({ status, onChange }: {
  status?: ApplicationStatus;
  onChange: (value?: ApplicationStatus) => void;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Filter by status, ${status ?? "All"}`}
        onPress={() => setVisible(true)} style={[styles.filter, !!status && styles.selected]}>
        <ListFilter size={17} color={colors.primary} />
        <Text style={styles.filterText}>{status ?? "All statuses"}</Text>
      </Pressable>
      <Modal visible={visible} transparent animationType="slide" onRequestClose={() => setVisible(false)}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Dismiss filters" onPress={() => setVisible(false)} />
          <SafeAreaView edges={["bottom"]} style={styles.sheet}>
            <View style={styles.row}>
              <Text style={styles.title}>Application status</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close filters" onPress={() => setVisible(false)} hitSlop={12}>
                <X color={colors.ink} size={22} />
              </Pressable>
            </View>
            <ScrollView>
              {filters.map((value) => (
                <Pressable key={value ?? "All"} accessibilityRole="radio" accessibilityState={{ checked: status === value }}
                  style={styles.option} onPress={() => { onChange(value); setVisible(false); }}>
                  <Text style={[styles.name, status === value && styles.blue]}>{value ?? "All statuses"}</Text>
                  {status === value && <Check color={colors.primary} size={20} />}
                </Pressable>
              ))}
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>
    </>
  );
}

function ApplicationCard({ item }: { item: AgentApplicationSummary }) {
  return (
    <Pressable accessibilityRole="button" accessibilityHint="Opens application details"
      onPress={() => router.push({ pathname: "/application/[id]", params: { id: item.id } })}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.row}>
        <Avatar name={item.applicantName} />
        <View style={styles.copy}>
          <Text style={styles.name}>{item.applicantName}</Text>
          <Text style={styles.meta}>{item.memberId} · {item.branch}</Text>
        </View>
        <ChevronRight size={19} color={colors.muted} />
      </View>
      <View style={styles.details}>
        <Text style={styles.amount} accessibilityLabel={`Requested amount ${currency(item.requestedAmount)}`}>
          {currency(item.requestedAmount)}
        </Text>
        <StatusBadge status={item.status} />
      </View>
      <Text style={styles.meta}>{item.id} · {formatDate(item.applicationDate)}</Text>
    </Pressable>
  );
}

function LoanGuideLink() {
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push("/loan-guide")}
      style={({ pressed }) => [styles.guide, pressed && styles.pressed]}>
      <CirclePlay size={26} color={colors.primary} />
      <View style={styles.copy}>
        <Text style={styles.name}>Personal loan tutorial</Text>
        <Text style={styles.meta}>Application to first EMI · Hindi · 2:20</Text>
      </View>
      <ChevronRight size={18} color={colors.primary} />
    </Pressable>
  );
}

function LoanListScreen() {
  const { user, expireSession } = useAuth();
  const [applications, setApplications] = useState<AgentApplicationSummary[]>([]);
  const [pagination, setPagination] = useState<AgentApplicationPage["pagination"] | null>(null);
  const [status, setStatus] = useState<ApplicationStatus | undefined>();
  const requestId = useRef(0);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPage = useCallback(async (page: number, append = false) => {
    const id = ++requestId.current;
    if (page === 1) setLoading(true);
    else setLoadingMore(true);
    setError(null);
    try {
      const result = await loanAgentApi.listApplications({
        page,
        limit: 20,
        search,
        status,
      });
      if (id !== requestId.current) return;
      setApplications((current) => append ? [...current, ...result.data] : result.data);
      setPagination(result.pagination);
    } catch (reason) {
      if (id !== requestId.current) return;
      if (!append) {
        setApplications([]);
        setPagination(null);
      }
      if (reason instanceof ApiError && reason.status === 401) {
        expireSession();
        router.replace("/");
      } else {
        setError(reason instanceof Error ? reason.message : "Could not load applications.");
      }
    } finally {
      if (id === requestId.current) {
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
      }
    }
  }, [search, status, expireSession]);

  useFocusEffect(useCallback(() => {
    void loadPage(1);
  }, [loadPage]));

  const refresh = () => {
    setRefreshing(true);
    void loadPage(1);
  };

  const renderItem = useCallback(
    ({ item }: { item: AgentApplicationSummary }) => <ApplicationCard item={item} />,
    [],
  );

  const filtered = !!(search || status);
  const date = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date());

  return (
    <SafeAreaView style={styles.safeArea}>
      <FlatList
        data={loading && !refreshing ? [] : applications}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={pageContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />}
        ListHeaderComponent={
          <View>
            <AccountHeader name={user?.name ?? "Agent"} role="Agent" />
            <Overview label={filtered ? "Matching applications" : "Total applications"}
              value={pagination && (!loading || refreshing) ? String(pagination.total) : "—"} caption={date} />
            {user && <AgentQuickActions user={user} />}
            <LoanGuideLink />
            <View style={styles.heading}>
              <Text style={styles.title}>Applications</Text>
              <StatusFilter status={status} onChange={setStatus} />
            </View>
            <SearchBox label="Search loan applications" placeholder="Member, branch or loan ID" onSearch={setSearch} />
            {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          </View>
        }
        ListEmptyComponent={loading ? (
          <ActivityIndicator style={styles.loading} color={colors.primary} />
        ) : error ? (
          <ActionButton variant="secondary" label="Try again" onPress={() => void loadPage(1)} />
        ) : (
          <View style={styles.empty}>
            <FileSearch color={colors.primary} size={30} />
            <Text style={styles.name}>{filtered ? "No matching applications" : "No applications yet"}</Text>
            {filtered && <Text style={styles.meta}>Try another search or status.</Text>}
          </View>
        )}
        ListFooterComponent={
          !loading && pagination && pagination.page < pagination.totalPages ? (
            <ActionButton label="Load more applications" variant="secondary" busy={loadingMore}
              onPress={() => void loadPage(pagination.page + 1, true)} />
          ) : undefined
        }
      />
    </SafeAreaView>
  );
}

function AgentWorkspace() {
  const today = new Date();
  const { user } = useAuth();

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={pageContent}>
        <AccountHeader name={user?.name ?? "Agent"} role="Agent" />
        <Overview label="Today"
          value={new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(today)}
          caption={new Intl.DateTimeFormat("en-IN", { weekday: "long" }).format(today)} />
        {user ? <AgentQuickActions user={user} /> : null}
        <LoanGuideLink />
      </ScrollView>
    </SafeAreaView>
  );
}

export default function HomeScreen() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}><ActivityIndicator size="large" color={colors.primary} /></View>
      </SafeAreaView>
    );
  }
  if (!user) return <LoginScreen />;
  if (user.role === "member") return <MemberDashboard />;
  return user.permissions.includes("personal_loans.read")
    ? <LoanListScreen />
    : <AgentWorkspace />;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.page },
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },
  loading: { marginVertical: 26 },
  guide: { ...panel, flexDirection: "row", gap: 12, alignItems: "center", marginTop: 16, paddingVertical: 13 },
  heading: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", marginTop: 18, marginBottom: 10, gap: 6 },
  title: { color: colors.ink, fontSize: 19, fontWeight: "800", letterSpacing: -0.4 },
  filter: { flexDirection: "row", alignItems: "center", minHeight: 44, paddingHorizontal: 6, gap: 6, borderRadius: 14 },
  filterText: { color: colors.primary, fontWeight: "700", fontSize: 13, flexShrink: 1 },
  selected: { backgroundColor: colors.accent, paddingHorizontal: 12 },
  backdrop: { flex: 1, backgroundColor: "rgba(8,19,54,0.48)", justifyContent: "flex-end" },
  sheet: { backgroundColor: "white", borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 22, gap: 14, maxHeight: "88%" },
  option: { minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderColor: colors.border },
  blue: { color: colors.primary },
  card: { ...panel, marginBottom: 12 },
  pressed: { backgroundColor: colors.accent },
  row: { flexDirection: "row", alignItems: "center", gap: 12, justifyContent: "space-between" },
  copy: { flex: 1 },
  name: { color: colors.ink, fontSize: 16, fontWeight: "700", flexShrink: 1 },
  meta: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 4 },
  details: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, borderTopWidth: 1, borderColor: colors.border, paddingTop: 12, marginTop: 13 },
  amount: { color: colors.ink, fontSize: 20, fontWeight: "800", letterSpacing: -0.4 },
  empty: { ...panel, alignItems: "center", paddingVertical: 30, gap: 9 },
  error: { color: colors.danger, backgroundColor: colors.dangerBg, borderRadius: 12, padding: 12, marginVertical: 8, lineHeight: 20 },
});
