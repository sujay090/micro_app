import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiError, memberPortalApi } from "../api/client";
import type { MemberPortalDashboard as DashboardData } from "../api/types";
import { useAuth } from "../providers/AuthProvider";
import { CalendarDays, CircleCheck, Clock3, Landmark, ReceiptText, Smartphone, Wallet, X } from "lucide-react-native";
import { AccountHeader, Overview, StatusBadge } from "./Workspace";
import { ActionButton } from "./ActionButton";
import { PaymentSheet } from "./PaymentSheet";
import { currency, formatDate } from "../format";
import { colors, pageContent, panel } from "../theme";

const tabs = [
  { label: "Loans", icon: Wallet },
  { label: "Schedule", icon: CalendarDays },
  { label: "Payments", icon: ReceiptText },
] as const;

type Tab = typeof tabs[number]["label"];

function LoanCard({ loan, onPay }: { loan: DashboardData["loans"][number]; onPay: () => void }) {
  const { width, fontScale } = useWindowDimensions();
  const compact = width / fontScale < 380;
  const progress = loan.payable > 0 ? Math.max(0, Math.min(100, loan.paid / loan.payable * 100)) : 0;
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        {!compact && <View style={styles.icon}><Landmark color={colors.primary} size={21} /></View>}
        <View style={styles.main}>
          <Text style={styles.title}>{loan.accountNumber}</Text>
          <Text style={styles.meta}>Disbursed {formatDate(loan.loanDate)}</Text>
        </View>
        <StatusBadge status={loan.status} />
      </View>
      <View style={styles.numbers}>
        <View style={styles.main}>
          <Text style={styles.meta}>Amount paid</Text>
          <Text style={styles.amount} numberOfLines={1} adjustsFontSizeToFit>{currency(loan.paid)}</Text>
        </View>
        <View style={styles.right}>
          <Text style={styles.meta}>Balance</Text>
          <Text style={styles.amount} numberOfLines={1} adjustsFontSizeToFit>{currency(loan.outstanding)}</Text>
        </View>
      </View>
      {loan.payable > 0 && (
        <View style={styles.track} accessibilityRole="progressbar" accessibilityLabel="Loan repayment"
          accessibilityValue={{ min: 0, max: 100, now: Math.floor(progress) }}>
          <View style={[styles.progress, { width: `${progress}%` }]} />
        </View>
      )}
      <View style={styles.between}>
        <Text style={styles.meta}>Loan amount {currency(loan.principal)}</Text>
        {loan.payable > 0 && <Text style={styles.paid}>{Math.floor(progress)}% of {currency(loan.payable)} repaid</Text>}
      </View>
      {loan.nextDueDate && (
        <View style={styles.due}>
          <CalendarDays size={17} color={colors.warning} />
          <Text style={styles.dueText}>Next due · {formatDate(loan.nextDueDate)}</Text>
        </View>
      )}
      {loan.status === "Active" && <ActionButton style={styles.pay} icon={Smartphone} label="Pay through UPI" onPress={onPay} />}
    </View>
  );
}

function SectionTitle({ children }: { children: string }) {
  return <Text style={styles.sectionTitle}>{children}</Text>;
}

export function MemberDashboard() {
  const { user, expireSession } = useAuth();
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("Loans");
  const [selectedLoan, setSelectedLoan] = useState<DashboardData["loans"][number] | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setDashboard(await memberPortalApi.getDashboard());
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        expireSession();
        router.replace("/");
      } else {
        setError(reason instanceof Error ? reason.message : "Could not load your account.");
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [expireSession]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  const activeLoans = dashboard?.loans.filter((loan) => loan.status === "Active") ?? [];
  const totalOutstanding = activeLoans.reduce((sum, loan) => sum + loan.outstanding, 0);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        key={tab}
        contentContainerStyle={pageContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
            tintColor={colors.primary} colors={[colors.primary]}
          />
        }
      >
        <AccountHeader role="Member" name={dashboard?.profile.name ?? user?.name ?? "Member"} />
        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        {!dashboard && <ActionButton label="Try again" variant="secondary" onPress={load} />}
        {dashboard && tab === "Loans" && (
          <>
            <Overview label="Total outstanding" value={currency(totalOutstanding)}
              caption={`${activeLoans.length} active loan${activeLoans.length === 1 ? "" : "s"} · ${dashboard.applications.length} application${dashboard.applications.length === 1 ? "" : "s"}`} />
            <SectionTitle>My loans</SectionTitle>
            {dashboard.loans.length ? dashboard.loans.map((loan) => (
              <LoanCard key={loan.accountNumber} loan={loan} onPay={() => setSelectedLoan(loan)} />
            )) : <EmptyText>No loan accounts yet.</EmptyText>}
            <SectionTitle>Applications</SectionTitle>
            {dashboard.applications.length ? dashboard.applications.map((application) => (
              <View key={application.applicationNumber} style={styles.card}>
                <View style={styles.between}>
                  <Text style={styles.title}>{application.applicationNumber}</Text>
                  <StatusBadge status={application.status} />
                </View>
                <Text style={styles.amount}>{currency(application.requestedAmount)}</Text>
                <Text style={styles.meta}>Requested on {formatDate(application.applicationDate)}</Text>
              </View>
            )) : <EmptyText>No loan applications found.</EmptyText>}
          </>
        )}
        {dashboard && tab === "Schedule" && (
          <>
            <Text style={styles.pageTitle}>Installment schedule</Text>
            {dashboard.installments.length ? dashboard.installments.map((item) => {
              const paid = item.outstanding <= 0;
              const Icon = paid ? CircleCheck : Clock3;
              return (
                <View key={`${item.accountNumber}-${item.installmentNumber}`} style={styles.record}>
                  <Icon size={21} color={paid ? colors.success : colors.warning} />
                  <View style={styles.main}>
                    <Text style={styles.title}>Installment {item.installmentNumber}</Text>
                    <Text style={styles.meta}>{item.accountNumber}</Text>
                    <Text style={styles.meta}>Due {formatDate(item.dueDate)}</Text>
                  </View>
                  <View style={styles.right}>
                    <Text style={styles.title}>{currency(item.amount)}</Text>
                    <Text style={paid ? styles.paid : styles.dueText}>{paid ? "Paid" : `${currency(item.outstanding)} due`}</Text>
                  </View>
                </View>
              );
            }) : <EmptyText>No installment schedule available.</EmptyText>}
          </>
        )}
        {dashboard && tab === "Payments" && (
          <>
            <Text style={styles.pageTitle}>UPI payment claims</Text>
            {submitted && (
              <View style={styles.notice}>
                <Text accessibilityRole="alert" style={styles.success}>Payment submitted. Staff verification is pending.</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Dismiss confirmation" hitSlop={12} onPress={() => setSubmitted(false)}>
                  <X size={18} color={colors.success} />
                </Pressable>
              </View>
            )}
            {dashboard.upiPayments.length ? dashboard.upiPayments.map((claim) => (
              <View key={claim.id} style={styles.card}>
                <View style={styles.between}>
                  <Text style={styles.title}>{claim.accountNumber}</Text>
                  <StatusBadge status={claim.status} />
                </View>
                <Text style={styles.amount}>{currency(claim.amount)}</Text>
                <Text style={styles.meta}>UTR · {claim.utr}</Text>
                {claim.selectedInstallmentNumber !== null && <Text style={styles.meta}>Installment {claim.selectedInstallmentNumber}</Text>}
                <Text style={styles.meta}>Submitted {formatDate(claim.submittedAt)}</Text>
                {claim.status === "Rejected" && claim.rejectionReason && <Text style={styles.error}>{claim.rejectionReason}</Text>}
                {claim.status === "Verified" && <Text style={styles.paid}>Verified by {claim.reviewedByName ?? "staff"}</Text>}
              </View>
            )) : <EmptyText>No UPI payment claims submitted.</EmptyText>}
            <SectionTitle>Payment history</SectionTitle>
            {dashboard.payments.length ? dashboard.payments.map((payment, index) => (
              <View key={`${payment.accountNumber}-${payment.date}-${index}`} style={styles.record}>
                <View style={styles.main}>
                  <Text style={styles.title}>{payment.accountNumber}</Text>
                  <Text style={styles.meta}>{formatDate(payment.date)} · {payment.paymentMethod}</Text>
                </View>
                <Text style={styles.title}>{currency(payment.amount)}</Text>
              </View>
            )) : <EmptyText>No payments recorded yet.</EmptyText>}
          </>
        )}
      </ScrollView>
      {dashboard && (
        <View style={styles.tabs} accessibilityRole="tablist">
          {tabs.map(({ label, icon: Icon }) => {
            const selected = label === tab;
            const color = selected ? colors.primary : colors.muted;
            return (
              <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected }} style={styles.tab}
                onPress={() => { setTab(label); setSubmitted(false); }}>
                <View style={[styles.tabIcon, selected && styles.selectedTab]}>
                  <Icon size={22} color={color} strokeWidth={selected ? 2.4 : 1.8} />
                </View>
                <Text style={[styles.tabLabel, { color }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {dashboard && selectedLoan && (
        <PaymentSheet loan={selectedLoan} installments={dashboard.installments} onClose={() => setSelectedLoan(null)}
          onSubmitted={() => {
            setSelectedLoan(null);
            setTab("Payments");
            setSubmitted(true);
            void load();
          }} />
      )}
    </SafeAreaView>
  );
}

function EmptyText({ children }: { children: string }) {
  return <Text style={styles.empty}>{children}</Text>;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.page },
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },
  pageTitle: { color: colors.ink, fontSize: 23, fontWeight: "800", letterSpacing: -0.6, marginVertical: 12 },
  sectionTitle: { color: colors.ink, fontSize: 20, fontWeight: "800", letterSpacing: -0.4, marginTop: 22, marginBottom: 12 },
  card: { ...panel, marginBottom: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  icon: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.accent },
  title: { color: colors.ink, fontSize: 15, fontWeight: "700", flexShrink: 1 },
  meta: { color: colors.muted, fontSize: 13, lineHeight: 18, marginTop: 3 },
  numbers: { flexDirection: "row", gap: 10, marginTop: 18 },
  amount: { color: colors.ink, fontSize: 20, fontWeight: "800", letterSpacing: -0.4, marginTop: 5 },
  track: { backgroundColor: colors.border, height: 8, borderRadius: 5, marginTop: 14, marginBottom: 6, overflow: "hidden" },
  progress: { height: "100%", backgroundColor: "#099B7D", borderRadius: 5 },
  between: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 6 },
  paid: { color: colors.success, fontSize: 13, fontWeight: "700", marginTop: 3 },
  due: { flexDirection: "row", gap: 8, alignItems: "center", backgroundColor: colors.warningBg, borderRadius: 12, padding: 11, marginTop: 16 },
  dueText: { color: colors.warning, fontSize: 13, fontWeight: "600", flexShrink: 1 },
  pay: { marginTop: 14 },
  record: { ...panel, flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  main: { flex: 1 },
  right: { flexShrink: 1, maxWidth: "48%", alignItems: "flex-end" },
  empty: { ...panel, color: colors.muted, fontSize: 14, textAlign: "center", paddingVertical: 25 },
  error: { color: colors.danger, backgroundColor: colors.dangerBg, borderRadius: 12, padding: 12, marginVertical: 12, lineHeight: 20 },
  notice: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.successBg, padding: 14, marginBottom: 12, borderRadius: 14 },
  success: { color: colors.success, fontSize: 14, lineHeight: 20, flex: 1 },
  tabs: { flexDirection: "row", backgroundColor: colors.surface, borderTopColor: colors.border, borderTopWidth: 1, paddingVertical: 8 },
  tab: { flex: 1, alignItems: "center", gap: 4 },
  tabIcon: { width: 56, paddingVertical: 5, alignItems: "center", borderRadius: 20 },
  selectedTab: { backgroundColor: colors.accent },
  tabLabel: { fontSize: 12, fontWeight: "700", textAlign: "center" },
});
