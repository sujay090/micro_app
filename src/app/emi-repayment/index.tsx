import { useCallback, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { Redirect, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChevronRight } from "lucide-react-native";
import { ApiError } from "../../api/client";
import { canSubmitEmi, emiApi, type Loan, type Submission } from "../../api/emi";
import { useAuth } from "../../providers/AuthProvider";
import { Avatar, PageHeader, SearchBox, StatusBadge } from "../../components/Workspace";
import { ActionButton } from "../../components/ActionButton";
import { currency, formatDate } from "../../format";
import { colors, panel, pageContent } from "../../theme";

export default function EmiRepayments() {
  const { user, loading, expireSession } = useAuth();
  const { view } = useLocalSearchParams<{ view?: string }>();
  const [mine, setMine] = useState(view === "mine");
  const [query, setQuery] = useState({ search: "", page: 1 });
  const { page } = query;
  const refresh = () => setQuery(current => ({ ...current }));
  const [rows, setRows] = useState<(Loan | Submission)[]>([]);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  useFocusEffect(useCallback(() => {
    if (!canSubmitEmi(user)) return;
    const controller = new AbortController();
    const signal = controller.signal;
    setBusy(true);
    setError("");
    const load = async () => {
      try {
        const result = mine ? await emiApi.mine(query.search, query.page, signal) : await emiApi.list(query.search, query.page, signal);
        if (signal.aborted) return;
        setRows(result.data);
        setMore("hasMore" in result ? result.hasMore : query.page * 20 < result.total);
      } catch (cause) {
        if (signal.aborted) return;
        if (cause instanceof ApiError && cause.status === 401) expireSession();
        setError(cause instanceof Error ? cause.message : "Could not load payments.");
      } finally {
        if (!signal.aborted) setBusy(false);
      }
    };
    void load();
    return () => controller.abort();
  }, [user, mine, query, expireSession]));

  if (loading) return <ActivityIndicator />;
  if (!canSubmitEmi(user)) return <Redirect href="/" />;
  return (
    <SafeAreaView style={styles.page}>
      <View style={styles.top}>
        <PageHeader title="EMI repayment" />
        <View style={styles.tabs}>
          {["Assigned loans", "My submissions"].map((label, index) => (
            <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: mine === !!index }}
              style={[styles.tab, mine === !!index && styles.selected]}
              onPress={() => { if (mine !== !!index) { setMine(!!index); setQuery({ search: "", page: 1 }); } }}>
              <Text style={[styles.name, styles.tabLabel, mine === !!index && styles.primary]}>{label}</Text>
            </Pressable>
          ))}
        </View>
        <SearchBox key={String(mine)} label="Search repayments"
          placeholder={mine ? "Account, member or reference" : "Account, member or mobile"}
          onSearch={search => setQuery({ search, page: 1 })} />
      </View>
      {busy ? <ActivityIndicator color={colors.primary} /> : error ? (
        <View style={styles.top}><Text style={styles.error}>{error}</Text>
          <ActionButton label="Retry" onPress={refresh} /></View>
      ) : (
        <FlatList data={rows} keyExtractor={item => item.id} keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list} refreshing={busy} onRefresh={refresh}
          ListEmptyComponent={<Text style={styles.meta}>{mine ? "No submissions found." : query.search ? "No matching assigned loans." : "No active loans assigned to you as officer or collector."}</Text>}
          renderItem={({ item }) => "accountNo" in item ? (
            <View style={styles.card}>
              <View style={styles.row}><Text style={styles.name}>{item.customerName}</Text><StatusBadge status={item.status} /></View>
              <Text style={styles.meta}>{item.accountNo} · {item.memberId}</Text>
              <View style={styles.amountRow}><Text style={styles.money}>{currency(item.amount)}</Text>
                <Text style={styles.meta}>{item.paymentMethod} · {formatDate(item.submittedAt)}</Text></View>
              {item.reference && <Text selectable style={styles.meta}>Reference · {item.reference}</Text>}
              {item.status === "Pending" && <Text style={styles.meta}>Awaiting panel approval. The loan balance is unchanged.</Text>}
              {item.rejectionReason && <Text style={styles.error}>Reason · {item.rejectionReason}</Text>}
              {item.repaymentId && <Text selectable style={styles.meta}>Receipt · {item.repaymentId}</Text>}
            </View>
          ) : (
            <Pressable accessibilityRole="button" style={({ pressed }) => [styles.card, pressed && styles.selected]}
              onPress={() => router.push({ pathname: "/emi-repayment/[id]", params: { id: item.id } })}>
              <View style={styles.row}><Avatar name={item.customerName} />
                <View style={styles.copy}><Text style={styles.name}>{item.customerName}</Text>
                  <Text style={styles.meta}>{item.memberId} · {item.mobileNumber}</Text></View>
                <ChevronRight size={19} color={colors.primary} /></View>
              <Text style={styles.meta}>{item.id} · {item.branch}</Text>
              <View style={styles.amountRow}><Text style={styles.meta}>Outstanding</Text><Text style={styles.money}>{currency(item.due)}</Text></View>
            </Pressable>
          )}
          ListFooterComponent={page > 1 || more ? <View style={styles.row}>
            <ActionButton label="Previous" variant="secondary" disabled={page === 1} onPress={() => setQuery({ ...query, page: page - 1 })} />
            <Text style={styles.meta}>{page}</Text>
            <ActionButton label="Next" variant="secondary" disabled={!more} onPress={() => setQuery({ ...query, page: page + 1 })} />
          </View> : undefined}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.page },
  top: { ...pageContent, paddingBottom: 0 },
  list: { ...pageContent, gap: 12, paddingTop: 0 },
  card: { ...panel, gap: 9 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  amountRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 6 },
  tabs: { flexDirection: "row", backgroundColor: colors.accent, padding: 4, borderRadius: 14, marginBottom: 14 },
  tab: { flex: 1, justifyContent: "center", padding: 8, minHeight: 46, borderRadius: 11 },
  tabLabel: { textAlign: "center" },
  selected: { backgroundColor: colors.surface },
  primary: { color: colors.primary },
  copy: { flex: 1, gap: 4 },
  name: { flexShrink: 1, color: colors.ink, fontSize: 15, fontWeight: "700" },
  meta: { color: colors.muted, lineHeight: 19, fontSize: 13 },
  money: { color: colors.primaryDark, fontSize: 18, fontWeight: "800" },
  error: { color: colors.danger, marginBottom: 8 },
});
