import { useState } from "react";
import { KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowUpRight, CheckCircle2, X } from "lucide-react-native";
import type { MemberPortalDashboard as DashboardData } from "../api/types";
import { memberPortalApi } from "../api/client";
import { currency, formatDate } from "../format";
import { colors, pageContent } from "../theme";
import { ActionButton } from "./ActionButton";

export function PaymentSheet({ loan, installments, onClose, onSubmitted }: {
  loan: DashboardData["loans"][number];
  installments: DashboardData["installments"];
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const selectedLoan = loan.accountNumber;
  const availableInstallments = installments
    .filter((item) => item.accountNumber === selectedLoan && item.outstanding > 0)
    .sort((left, right) => left.installmentNumber - right.installmentNumber);
  const first = availableInstallments[0];
  const [selectedInstallmentNumber, setSelectedInstallmentNumber] = useState(first?.installmentNumber);
  const [paymentAmount, setPaymentAmount] = useState(first?.outstanding.toFixed(2) ?? "");
  const [upiError, setUpiError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [utr, setUtr] = useState("");
  const [payerUpi, setPayerUpi] = useState("");
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentNotice, setPaymentNotice] = useState<string | null>(null);

  const selectedInstallment = availableInstallments.find(
    (installment) => installment.installmentNumber === selectedInstallmentNumber,
  );
  const maxPaymentAmount = selectedInstallment
    ? availableInstallments
      .filter((installment) => installment.installmentNumber >= selectedInstallment.installmentNumber)
      .reduce((sum, installment) => sum + installment.outstanding, 0)
    : 0;

  const submitUpiPayment = async () => {
    if (paymentBusy || opening) return;
    if (!selectedInstallmentNumber || !selectedInstallment) {
      setPaymentNotice("Choose an unpaid installment.");
      return;
    }
    const amount = Number(paymentAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setPaymentNotice("Enter a valid payment amount.");
      return;
    }
    if (amount > maxPaymentAmount + 0.001) {
      setPaymentNotice(`Amount cannot exceed ${currency(maxPaymentAmount)} from this installment onward.`);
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
        installmentNumber: selectedInstallmentNumber,
        utr: utr.trim(),
        payerUpiId: payerUpi.trim() || undefined,
      });
      onSubmitted();
    } catch (reason) {
      setPaymentNotice(reason instanceof Error ? reason.message : "Could not submit the payment.");
    } finally {
      setPaymentBusy(false);
    }
  };

  const openUpiPayment = async () => {
    if (paymentBusy || opening) return;
    const amount = Number(paymentAmount);
    if (!selectedInstallmentNumber || !selectedInstallment) {
      setUpiError("Choose an unpaid installment.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > maxPaymentAmount + 0.001) {
      setUpiError("Enter the amount before opening UPI apps.");
      return;
    }
    setUpiError(null);
    setOpening(true);
    try {
      const config = await memberPortalApi.getUpiConfig();
      const params = new URLSearchParams({
        pa: config.upiId,
        pn: config.payeeName,
        am: amount.toFixed(2),
        tn: `Loan ${loan.accountNumber} installment ${selectedInstallmentNumber}`,
        cu: "INR",
      });
      await Linking.openURL(`upi://pay?${params.toString()}`);
    } catch (reason) {
      setUpiError(reason instanceof Error ? reason.message : "Could not open UPI.");
    } finally {
      setOpening(false);
    }
  };

  return (
    <Modal animationType="slide" onRequestClose={() => { if (!paymentBusy && !opening) onClose(); }}>
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.safe}>
          <View style={styles.header}>
            <View style={styles.copy}>
              <Text style={styles.heading}>UPI payment</Text>
              <Text style={styles.meta}>{selectedLoan}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Close payment" onPress={onClose}
              disabled={paymentBusy || opening} style={styles.close}>
              <X size={22} color={colors.ink} />
            </Pressable>
          </View>
          {!first ? <Text style={styles.empty}>No unpaid installments for this loan.</Text> : (
            <ScrollView contentContainerStyle={pageContent} keyboardShouldPersistTaps="handled">
              <Text style={styles.step}>1. Choose an installment</Text>
              <ScrollView horizontal contentContainerStyle={styles.choices} keyboardShouldPersistTaps="handled">
                {availableInstallments.map((item) => {
                  const selected = item.installmentNumber === selectedInstallmentNumber;
                  return (
                    <Pressable key={item.installmentNumber} accessibilityRole="radio" accessibilityState={{ checked: selected }}
                      style={[styles.choice, selected && styles.chosen]} disabled={paymentBusy || opening}
                      onPress={() => {
                        setSelectedInstallmentNumber(item.installmentNumber);
                        setPaymentAmount(item.outstanding.toFixed(2));
                        setPaymentNotice(null);
                        setUpiError(null);
                      }}>
                      <Text style={styles.label}>Installment {item.installmentNumber}</Text>
                      <Text style={styles.amount}>{currency(item.outstanding)}</Text>
                      <Text style={styles.meta}>Due {formatDate(item.dueDate)}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <Text style={styles.label}>Amount (₹)</Text>
              <TextInput keyboardType="decimal-pad" accessibilityLabel="Amount in rupees"
                editable={!paymentBusy && !opening} style={styles.input} value={paymentAmount} onChangeText={(text) => { setPaymentAmount(text); setUpiError(null); setPaymentNotice(null); }} />
              <Text style={styles.meta}>Pay up to {currency(maxPaymentAmount)}. You can pay part now or add extra toward later installments.</Text>
              {upiError && <Text accessibilityRole="alert" style={styles.error}>{upiError}</Text>}
              <ActionButton variant="secondary" icon={ArrowUpRight} busy={opening} disabled={paymentBusy}
                label="Open UPI app" onPress={openUpiPayment} style={styles.button} />
              <View style={styles.divider} />
              <Text style={styles.step}>2. Share payment details</Text>
              <Text style={styles.intro}>Already paid? Enter the reference from your UPI receipt for staff verification.</Text>
              <Text style={styles.label}>UTR / transaction reference</Text>
              <TextInput accessibilityLabel="UTR or transaction reference" autoCapitalize="characters" autoCorrect={false}
                style={styles.input} value={utr} onChangeText={setUtr} editable={!paymentBusy} />
              <Text style={styles.label}>Your UPI ID (optional)</Text>
              <TextInput accessibilityLabel="Your UPI ID (optional)" autoCapitalize="none" autoCorrect={false}
                style={styles.input} value={payerUpi} onChangeText={setPayerUpi} editable={!paymentBusy} />
              {paymentNotice && <Text accessibilityRole="alert" style={styles.error}>{paymentNotice}</Text>}
              <ActionButton icon={CheckCircle2} label="Submit UTR for verification" disabled={opening}
                busy={paymentBusy} onPress={submitUpiPayment} style={styles.button} />
            </ScrollView>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "white" },
  header: { ...pageContent, flexDirection: "row", alignItems: "center", paddingBottom: 15, borderBottomWidth: 1, borderColor: colors.border },
  copy: { flex: 1 },
  heading: { fontSize: 22, color: colors.ink, fontWeight: "800" },
  close: { alignItems: "center", justifyContent: "center", backgroundColor: colors.page, width: 46, height: 46, borderRadius: 24 },
  empty: { padding: 22, color: colors.muted },
  step: { fontSize: 18, color: colors.ink, fontWeight: "800" },
  label: { color: colors.ink, fontSize: 14, fontWeight: "700" },
  meta: { fontSize: 13, color: colors.muted, lineHeight: 19, marginTop: 3 },
  intro: { fontSize: 14, color: colors.muted, lineHeight: 20, marginVertical: 12 },
  choices: { gap: 10, paddingVertical: 16 },
  choice: { borderWidth: 1, borderColor: colors.border, padding: 14, borderRadius: 16 },
  chosen: { borderColor: colors.primary, backgroundColor: colors.accent },
  amount: { fontSize: 20, fontWeight: "800", color: colors.primaryDark, marginTop: 6 },
  input: { backgroundColor: colors.page, borderWidth: 1, borderColor: colors.border, borderRadius: 14, minHeight: 50, marginTop: 7, marginBottom: 12, paddingHorizontal: 14, fontSize: 16, color: colors.ink },
  button: { marginTop: 12 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 20 },
  error: { color: colors.danger, backgroundColor: colors.dangerBg, padding: 12, borderRadius: 12 },
});
