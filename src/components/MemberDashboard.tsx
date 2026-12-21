import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiError, memberPortalApi } from "../api/client";
import type { MemberPortalDashboard as DashboardData } from "../api/types";
import { useAuth } from "../providers/AuthProvider";
import { colors } from "../theme";

function currency(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? value
    : new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(date);
}

function SectionTitle({ children }: { children: string }) {
  return <Text style={styles.sectionTitle}>{children}</Text>;
}

export function MemberDashboard() {
  const { user, logout, expireSession } = useAuth();
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedLoan, setSelectedLoan] = useState<string | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [utr, setUtr] = useState("");
  const [payerUpi, setPayerUpi] = useState("");
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState<string | null>(null);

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

  const handleLogout = async () => {
    try {
      await logout();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not log out.");
    }
  };

  const submitUpiPayment = async () => {
    if (!selectedLoan) {
      setPaymentNotice("Choose a loan account.");
      return;
    }
    const amount = Number(paymentAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setPaymentNotice("Enter a valid payment amount.");
      return;
    }
    if (!/^[A-Za-z0-9]{6,200}$/.test(utr.trim())) {
      setPaymentNotice("Enter a valid UTR/transaction reference.");
      return;
    }
    setPaymentBusy(true);
    setPaymentNotice(null);
    try {
      await memberPortalApi.submitUpiPayment({
        accountNumber: selectedLoan,
        amount,
        utr: utr.trim(),
        payerUpiId: payerUpi.trim() || undefined,
      });
      setUtr("");
      setPayerUpi("");
      setPaymentAmount("");
      setSelectedLoan(null);
      setPaymentNotice("Payment submitted. It is pending staff verification.");
      await load();
    } catch (reason) {
      setPaymentNotice(reason instanceof Error ? reason.message : "Could not submit the payment.");
    } finally {
      setPaymentBusy(false);
    }
  };

  const openUpiPayment = async (loan: DashboardData["loans"][number]) => {
    const amount = Number(paymentAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setPaymentNotice("Enter the amount before opening UPI apps.");
      return;
    }
    try {
      const config = await memberPortalApi.getUpiConfig();
      const params = new URLSearchParams({
        pa: config.upiId,
        pn: config.payeeName,
        am: amount.toFixed(2),
        tn: `Loan ${loan.accountNumber}`,
        cu: "INR",
      });
      await Linking.openURL(`upi://pay?${params.toString()}`);
    } catch (reason) {
      setPaymentNotice(reason instanceof Error ? reason.message : "Could not open UPI.");
    }
  };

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
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
            tintColor={colors.primary}
          />
        }
      >
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.eyebrow}>MEMBER PORTAL</Text>
            <Text style={styles.title}>Hello, {dashboard?.profile.name.split(" ")[0] ?? user?.name}</Text>
            <Text style={styles.subtitle}>
              {dashboard?.profile.memberNumber} · {dashboard?.profile.branch || "Branch not assigned"}
            </Text>
          </View>
          <Pressable accessibilityRole="button" onPress={() => void handleLogout()} style={styles.logout}>
            <Text style={styles.logoutText}>Log out</Text>
          </Pressable>
        </View>

        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

        {dashboard ? (
          <>
            <View style={styles.summaryCard}>
              <Text style={styles.summaryLabel}>TOTAL OUTSTANDING</Text>
              <Text style={styles.summaryAmount}>{currency(totalOutstanding)}</Text>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryBottom}>
                <Text style={styles.summaryMeta}>Active loans</Text>
                <Text style={styles.summaryMetaValue}>{activeLoans.length}</Text>
                <Text style={styles.summaryMeta}>Applications</Text>
                <Text style={styles.summaryMetaValue}>{dashboard.applications.length}</Text>
              </View>
            </View>

            <SectionTitle>My profile</SectionTitle>
            <View style={styles.card}>
              <ProfileRow label="Member number" value={dashboard.profile.memberNumber} />
              <ProfileRow label="Registered mobile" value={dashboard.profile.mobileNumber} />
              {dashboard.profile.email ? <ProfileRow label="Email" value={dashboard.profile.email} /> : null}
              <ProfileRow label="Member status" value={dashboard.profile.registrationStatus} />
              <ProfileRow label="Registered" value={formatDate(dashboard.profile.registrationDate)} last />
            </View>

            <SectionTitle>My loans</SectionTitle>
            {dashboard.loans.length ? dashboard.loans.map((loan) => (
              <View key={loan.accountNumber} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{loan.accountNumber}</Text>
                  <Text style={[styles.status, loan.status === "Active" ? styles.active : styles.closed]}>
                    {loan.status}
                  </Text>
                </View>
                <Text style={styles.meta}>Disbursed {formatDate(loan.loanDate)}</Text>
                <View style={styles.loanNumbers}>
                  <LoanAmount label="Loan amount" value={currency(loan.principal)} />
                  <LoanAmount label="Paid" value={currency(loan.paid)} />
                  <LoanAmount label="Balance" value={currency(loan.outstanding)} />
                </View>
                {loan.nextDueDate ? (
                  <Text style={styles.dueNotice}>Next unpaid installment: {formatDate(loan.nextDueDate)}</Text>
                ) : null}
                {loan.status === "Active" ? (
                  <Pressable
                    accessibilityRole="button"
                    style={styles.payButton}
                    onPress={() => {
                      setSelectedLoan(loan.accountNumber);
                      setPaymentAmount(loan.outstanding.toFixed(2));
                      setPaymentNotice(null);
                    }}
                  >
                    <Text style={styles.payButtonText}>Pay through UPI</Text>
                  </Pressable>
                ) : null}
              </View>
            )) : <EmptyText>No loan accounts yet.</EmptyText>}

            {selectedLoan ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>UPI payment for {selectedLoan}</Text>
                <Text style={styles.meta}>Pay with any UPI app, then enter the UTR/transaction ID below.</Text>
                <TextInput
                  keyboardType="decimal-pad"
                  placeholder="Amount"
                  placeholderTextColor={colors.muted}
                  style={styles.paymentInput}
                  value={paymentAmount}
                  onChangeText={setPaymentAmount}
                />
                <TextInput
                  autoCapitalize="characters"
                  placeholder="UTR / transaction reference"
                  placeholderTextColor={colors.muted}
                  style={styles.paymentInput}
                  value={utr}
                  onChangeText={setUtr}
                />
                <TextInput
                  autoCapitalize="none"
                  placeholder="Your UPI ID (optional)"
                  placeholderTextColor={colors.muted}
                  style={styles.paymentInput}
                  value={payerUpi}
                  onChangeText={setPayerUpi}
                />
                {paymentNotice ? <Text style={styles.paymentNotice}>{paymentNotice}</Text> : null}
                <Pressable
                  accessibilityRole="button"
                  style={styles.payButton}
                  onPress={() => {
                    const loan = dashboard.loans.find((item) => item.accountNumber === selectedLoan);
                    if (loan) void openUpiPayment(loan);
                  }}
                >
                  <Text style={styles.payButtonText}>Open UPI app</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={paymentBusy}
                  style={[styles.payButton, styles.submitPaymentButton]}
                  onPress={() => void submitUpiPayment()}
                >
                  <Text style={styles.payButtonText}>
                    {paymentBusy ? "Submitting..." : "Submit UTR for verification"}
                  </Text>
                </Pressable>
              </View>
            ) : null}

            <SectionTitle>Applications</SectionTitle>
            {dashboard.applications.length ? dashboard.applications.map((application) => (
              <View key={application.applicationNumber} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{application.applicationNumber}</Text>
                  <Text style={styles.status}>{application.status}</Text>
                </View>
                <Text style={styles.meta}>Requested {currency(application.requestedAmount)}</Text>
                <Text style={styles.meta}>Applied {formatDate(application.applicationDate)}</Text>
              </View>
            )) : <EmptyText>No loan applications found.</EmptyText>}

            <SectionTitle>Installments</SectionTitle>
            {dashboard.installments.length ? dashboard.installments.map((installment) => (
              <View key={`${installment.accountNumber}-${installment.installmentNumber}`} style={styles.listRow}>
                <View style={styles.listMain}>
                  <Text style={styles.cardTitle}>Installment {installment.installmentNumber}</Text>
                  <Text style={styles.meta}>{installment.accountNumber} · Due {formatDate(installment.dueDate)}</Text>
                </View>
                <View style={styles.listRight}>
                  <Text style={styles.listAmount}>{currency(installment.amount)}</Text>
                  <Text style={styles.meta}>{installment.outstanding <= 0 ? "Paid" : `${currency(installment.outstanding)} due`}</Text>
                </View>
              </View>
            )) : <EmptyText>No installment schedule available.</EmptyText>}

            <SectionTitle>Payment history</SectionTitle>
            {dashboard.payments.length ? dashboard.payments.map((payment, index) => (
              <View key={`${payment.accountNumber}-${payment.date}-${index}`} style={styles.listRow}>
                <View style={styles.listMain}>
                  <Text style={styles.cardTitle}>{payment.accountNumber}</Text>
                  <Text style={styles.meta}>{formatDate(payment.date)} · {payment.paymentMethod}</Text>
                </View>
                <Text style={styles.listAmount}>{currency(payment.amount)}</Text>
              </View>
            )) : <EmptyText>No payments recorded yet.</EmptyText>}

            <SectionTitle>UPI payment claims</SectionTitle>
            {dashboard.upiPayments.length ? dashboard.upiPayments.map((claim) => (
              <View key={claim.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{claim.accountNumber}</Text>
                  <Text
                    style={[
                      styles.status,
                      claim.status === "Pending" ? styles.active
                        : claim.status === "Verified" ? styles.closed
                          : styles.rejected,
                    ]}
                  >
                    {claim.status}
                  </Text>
                </View>
                <Text style={styles.meta}>UTR: {claim.utr}</Text>
                <Text style={styles.meta}>Amount: {currency(claim.amount)}</Text>
                <Text style={styles.meta}>Submitted: {formatDate(claim.submittedAt)}</Text>
                {claim.status === "Rejected" && claim.rejectionReason ? (
                  <Text style={styles.dueNotice}>Reason: {claim.rejectionReason}</Text>
                ) : null}
                {claim.status === "Verified" ? (
                  <Text style={styles.successNotice}>Verified by {claim.reviewedByName ?? "staff"}</Text>
                ) : null}
              </View>
            )) : <EmptyText>No UPI payment claims submitted.</EmptyText>}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function ProfileRow({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.profileRow, !last && styles.profileBorder]}>
      <Text style={styles.meta}>{label}</Text>
      <Text style={styles.profileValue}>{value}</Text>
    </View>
  );
}

function LoanAmount({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.loanAmount}>
      <Text style={styles.meta}>{label}</Text>
      <Text style={styles.loanValue}>{value}</Text>
    </View>
  );
}

function EmptyText({ children }: { children: string }) {
  return <Text style={styles.empty}>{children}</Text>;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.page },
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },
  content: { padding: 20, paddingTop: 12, paddingBottom: 36 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 22 },
  headerText: { flex: 1, paddingRight: 10 },
  eyebrow: { color: colors.primary, fontSize: 11, letterSpacing: 1.5, fontWeight: "800" },
  title: { color: colors.ink, fontSize: 26, fontWeight: "800", marginTop: 6 },
  subtitle: { color: colors.muted, fontSize: 12, marginTop: 5 },
  logout: { backgroundColor: colors.surface, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 13, borderWidth: 1, borderColor: colors.border },
  logoutText: { color: colors.ink, fontSize: 12, fontWeight: "700" },
  summaryCard: { backgroundColor: colors.ink, borderRadius: 20, padding: 20, marginBottom: 24 },
  summaryLabel: { color: "#B8C7D9", fontSize: 10, letterSpacing: 1.2, fontWeight: "700" },
  summaryAmount: { color: "#FFFFFF", fontSize: 30, fontWeight: "800", marginTop: 8 },
  summaryDivider: { height: 1, backgroundColor: "rgba(255,255,255,0.2)", marginVertical: 16 },
  summaryBottom: { flexDirection: "row", alignItems: "center", gap: 8 },
  summaryMeta: { color: "#B8C7D9", fontSize: 11 },
  summaryMetaValue: { color: "#FFFFFF", fontSize: 15, fontWeight: "800", marginRight: 12 },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: "800", marginTop: 8, marginBottom: 10 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 15, marginBottom: 10 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  cardTitle: { color: colors.ink, fontSize: 14, fontWeight: "800", flexShrink: 1 },
  status: { color: colors.primaryDark, backgroundColor: colors.accent, fontSize: 10, fontWeight: "800", overflow: "hidden", borderRadius: 9, paddingVertical: 5, paddingHorizontal: 8 },
  active: { color: colors.warning, backgroundColor: colors.warningBg },
  closed: { color: colors.success, backgroundColor: colors.successBg },
  meta: { color: colors.muted, fontSize: 11, marginTop: 5 },
  profileRow: { paddingVertical: 10 },
  profileBorder: { borderBottomColor: colors.border, borderBottomWidth: 1 },
  profileValue: { color: colors.ink, fontSize: 13, fontWeight: "700", marginTop: 3 },
  loanNumbers: { flexDirection: "row", marginTop: 16, gap: 8 },
  loanAmount: { flex: 1 },
  loanValue: { color: colors.ink, fontSize: 13, fontWeight: "800", marginTop: 4 },
  dueNotice: { color: colors.warning, backgroundColor: colors.warningBg, borderRadius: 9, padding: 9, fontSize: 11, fontWeight: "700", marginTop: 12 },
  rejected: { color: colors.danger, backgroundColor: colors.dangerBg },
  payButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    alignItems: "center",
    paddingVertical: 12,
    marginTop: 12,
  },
  submitPaymentButton: { backgroundColor: colors.primaryDark },
  payButtonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "800" },
  paymentInput: {
    minHeight: 48,
    backgroundColor: colors.page,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    color: colors.ink,
    marginTop: 10,
  },
  paymentNotice: {
    color: colors.primaryDark,
    backgroundColor: colors.accent,
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
    fontSize: 12,
  },
  successNotice: {
    color: colors.success,
    backgroundColor: colors.successBg,
    borderRadius: 9,
    padding: 9,
    marginTop: 8,
    fontSize: 11,
    fontWeight: "700",
  },
  listRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, padding: 13, marginBottom: 8, gap: 8 },
  listMain: { flex: 1 },
  listRight: { alignItems: "flex-end" },
  listAmount: { color: colors.ink, fontSize: 13, fontWeight: "800" },
  empty: { color: colors.muted, fontSize: 12, padding: 15, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 14, marginBottom: 10 },
  error: { color: colors.danger, backgroundColor: colors.dangerBg, borderRadius: 12, padding: 12, marginBottom: 12, lineHeight: 20 },
});
