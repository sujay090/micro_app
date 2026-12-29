import { useEffect, useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowRight, Check, Clock3 } from "lucide-react-native";
import { ApiError } from "../../api/client";
import { canSubmitEmi, emiApi, methods, type Account, type PaymentMode, type Submission } from "../../api/emi";
import { useAuth } from "../../providers/AuthProvider";
import { ActionButton } from "../../components/ActionButton";
import { PageHeader, StatusBadge } from "../../components/Workspace";
import { currency, formatDate } from "../../format";
import { colors, pageContent, panel } from "../../theme";

function PaymentHistory({ account }: { account: Account }) {
  const [collections, setCollections] = useState(false);
  const [limit, setLimit] = useState(10);
  const count = collections ? account.transactions.length : account.schedule.length;
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Payment history</Text>
      <View style={styles.row}>
        {["Instalments", "Collections"].map((label, i) => (
          <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: collections === !!i }}
            style={[styles.mode, collections === !!i && styles.selected]}
            onPress={() => { setCollections(!!i); setLimit(10); }}>
            <Text style={styles.label}>{label} · {i ? account.transactions.length : account.schedule.length}</Text>
          </Pressable>
        ))}
      </View>
      {!count && <Text style={styles.muted}>No records yet.</Text>}
      {collections ? account.transactions.slice(0, limit).map(row => (
        <View key={row.id} style={styles.line}>
          <View style={styles.row}><Text style={styles.label}>{currency(row.amount)} · {row.paymentMethod}</Text>
            <Text style={styles.muted}>{formatDate(row.date)}</Text></View>
          <Text style={styles.muted}>Collected by {row.receivedBy}</Text>
          {!!row.reference && <Text selectable style={styles.muted}>Reference · {row.reference}</Text>}
          <Text selectable style={styles.muted}>Receipt · {row.id}</Text>
        </View>
      )) : account.schedule.slice(0, limit).map(row => (
        <View key={row.installmentNumber} style={styles.line}>
          <View style={styles.row}><Text style={styles.label}>#{row.installmentNumber} · {formatDate(row.dueDate)}</Text>
            <StatusBadge status={row.status} /></View>
          <Text style={styles.muted}>Due {currency(row.amount)}    Paid {currency(row.paidAmount)}</Text>
        </View>
      ))}
      {count > limit && <ActionButton label="Show more" variant="secondary" onPress={() => setLimit(limit + 10)} />}
    </View>
  );
}

export default function EmiEntry() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, loading, expireSession } = useAuth();
  const [account, setAccount] = useState<Account | null>(null);
  const [loadError, setLoadError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState<PaymentMode>("Cash");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Pick<Submission, "id" | "status"> | null>(null);
  const sending = useRef(false);
  const attempt = useRef<{ key: string; payload: string } | null>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (!canSubmitEmi(user)) return;
    const controller = new AbortController();
    emiApi.account(id, controller.signal).then(data => {
      if (!controller.signal.aborted) setAccount(data.account);
    }).catch(cause => {
      if (controller.signal.aborted) return;
      if (cause instanceof ApiError && cause.status === 401) expireSession();
      setLoadError(cause instanceof Error ? cause.message : "Could not load the account.");
    });
    return () => controller.abort();
  }, [id, refresh, user, expireSession]);

  function check() {
    if (!account || account.status !== "Active") return;
    if (!/^\d+(\.\d{1,2})?$/.test(amount.trim()) || Number(amount) <= 0 || Number(amount) > account.due) {
      setError(`Enter a positive amount up to ${currency(account.due)}, with at most two decimal places.`);
      return;
    }
    if (mode !== "Cash" && !reference.trim()) {
      setError("Enter the transaction reference for this payment.");
      return;
    }
    setError("");
    setReview(true);
    scroll.current?.scrollTo({ y: 0 });
  }

  async function submit() {
    if (sending.current || !account || !review || result || account.id !== id) return;
    sending.current = true;
    setBusy(true);
    setError("");
    const body = { amount: Number(amount), paymentMethod: mode, reference: reference.trim() || undefined, notes: notes.trim() || undefined };
    const payload = JSON.stringify([id, body]);
    // Reuse the key after a lost response, even if the agent reopens the review.
    if (attempt.current?.payload !== payload) {
      attempt.current = { key: `${Date.now()}-${Math.random().toString(36).slice(2)}`, payload };
    }
    try {
      setResult(await emiApi.submit(id, { ...body, requestKey: attempt.current.key }));
      scroll.current?.scrollTo({ y: 0 });
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) expireSession();
      setError(cause instanceof Error ? cause.message : "Check My submissions before trying again.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  if (loading) return <ActivityIndicator />;
  if (!canSubmitEmi(user)) return <Redirect href="/" />;
  return (
    <SafeAreaView style={styles.page}>
      <KeyboardAvoidingView style={styles.page} behavior="height">
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <PageHeader title={result ? "Submission status" : review ? "Review payment" : "EMI payment entry"} back="EMI repayment" />
          {loadError ? <View style={styles.card}>
            <Text style={styles.error}>{loadError}</Text>
            <ActionButton label="Retry" onPress={() => { setLoadError(""); setRefresh(v => v + 1); }} />
          </View> : !account ? <ActivityIndicator color={colors.primary} /> : <>
            <View style={styles.hero}>
              <Text style={styles.light}>{account.id} · {account.memberId}</Text>
              <Text style={styles.member}>{account.customerName}</Text>
              <Text style={styles.light}>{account.mobileNumber} · {account.branch}</Text>
              <View style={styles.balance}><Text style={styles.light}>Outstanding</Text>
                <Text style={styles.member}>{currency(account.due)}</Text></View>
              <Text style={styles.light}>{currency(account.payment)} paid of {currency(account.payable)}</Text>
            </View>
            {result ? <View style={styles.card}>
              <StatusBadge status={result.status} />
              <Text style={styles.title}>{currency(Number(amount))} · {mode}</Text>
              <Text style={styles.muted}>{result.status === "Pending"
                ? "Sent for approval. The loan balance will update only after acceptance. Do not collect this amount again."
                : "This entry was already reviewed. Check My submissions for details."}</Text>
              <Text selectable style={styles.muted}>Request · {result.id}</Text>
              <ActionButton label="My submissions" icon={Clock3} onPress={() => router.replace({ pathname: "/emi-repayment", params: { view: "mine" } })} />
            </View> : review ? <View style={styles.card}>
              <Text style={styles.title}>{currency(Number(amount))} · {mode}</Text>
              <Text style={styles.muted}>Reference · {reference.trim() || "—"}</Text>
              <Text style={styles.muted}>Remarks · {notes.trim() || "—"}</Text>
              <Text style={styles.notice}>Panel approval is required. Accepted payments apply to the oldest unpaid instalments first.</Text>
              {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
              <ActionButton label="Submit for approval" icon={Check} busy={busy} onPress={submit} />
              <ActionButton label="Edit payment" variant="secondary" disabled={busy} onPress={() => { setReview(false); setError(""); }} />
            </View> : account.status !== "Active" || account.due <= 0 ? <Text style={styles.notice}>This loan has no outstanding balance.</Text> :
              <View style={styles.card}>
                <Text style={styles.title}>Enter payment</Text>
                <Text style={styles.label}>Payment amount (₹)</Text>
                <TextInput accessibilityLabel="Payment amount" keyboardType="decimal-pad" placeholder="0.00"
                  placeholderTextColor={colors.muted} maxLength={15} style={[styles.input, styles.amount]} value={amount}
                  onChangeText={v => { setAmount(v); setError(""); }} />
                <Text style={styles.label}>Payment mode</Text>
                <View style={styles.row}>{methods.map(method => (
                  <Pressable key={method} accessibilityRole="radio" accessibilityState={{ checked: mode === method }}
                    style={[styles.mode, mode === method && styles.selected]} onPress={() => { setMode(method); setError(""); }}>
                    <Text style={styles.label}>{method}</Text>{mode === method && <Check size={16} color={colors.primary} />}
                  </Pressable>
                ))}</View>
                <Text style={styles.label}>Transaction reference{mode === "Cash" ? " (optional)" : ""}</Text>
                <TextInput accessibilityLabel="Transaction reference" value={reference} maxLength={200} style={styles.input}
                  placeholder="Enter reference number" placeholderTextColor={colors.muted} onChangeText={v => { setReference(v); setError(""); }} />
                <Text style={styles.label}>Remarks (optional)</Text>
                <TextInput accessibilityLabel="Remarks" value={notes} maxLength={2000} multiline style={styles.input}
                  placeholder="Add a note" placeholderTextColor={colors.muted} onChangeText={setNotes} />
                {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
                <ActionButton label="Review payment" icon={ArrowRight} onPress={check} />
              </View>}
            {!review && <PaymentHistory account={account} />}
          </>}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.page },
  content: { ...pageContent, gap: 12 },
  hero: { ...panel, backgroundColor: colors.midnight, gap: 5, padding: 19 },
  member: { color: "#fff", fontWeight: "800", fontSize: 21 },
  light: { color: "#DDE7FF", fontSize: 13, lineHeight: 19 },
  balance: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 5, marginTop: 10 },
  card: { ...panel, gap: 12 },
  title: { color: colors.ink, fontWeight: "800", fontSize: 18 },
  label: { color: colors.ink, fontSize: 14, fontWeight: "600", flexShrink: 1 },
  input: { color: colors.ink, backgroundColor: colors.page, minHeight: 48, padding: 12, borderColor: colors.border, borderWidth: 1, borderRadius: 12, fontSize: 15 },
  amount: { fontSize: 22, fontWeight: "800", color: colors.primaryDark },
  row: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap", justifyContent: "space-between" },
  mode: { minHeight: 46, borderRadius: 11, borderWidth: 1, borderColor: colors.border, padding: 9, flexGrow: 1, flexBasis: "46%", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 },
  selected: { borderColor: colors.primary, backgroundColor: colors.accent },
  line: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, gap: 4 },
  muted: { color: colors.muted, lineHeight: 19, fontSize: 13 },
  notice: { color: colors.warning, backgroundColor: colors.warningBg, borderRadius: 12, padding: 12, lineHeight: 20 },
  error: { color: colors.danger, lineHeight: 20, fontWeight: "600" },
});
