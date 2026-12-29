import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { agentMemberApi, loanAgentApi } from "../../api/client";
import type {
  MemberRecord,
  MemberSummary,
  NewPersonalLoanApplication,
} from "../../api/types";
import { ActionButton } from "../../components/ActionButton";
import { useAuth } from "../../providers/AuthProvider";
import {
  calculateApplicationRepayment,
  getDurationUnit,
  getInstallmentCount,
  getNextRepaymentDate,
  type DayAdjustment,
  type InterestMethod,
  type RepaymentFrequency,
  type RoundingMethod,
} from "../../loanCalculations";
import { PageHeader } from "../../components/Workspace";
import { colors, pageContent, panel } from "../../theme";

const steps = ["Member", "Loan details", "Interest", "Repayment", "Guarantor", "Documents", "Summary"];
const frequencies: RepaymentFrequency[] = ["Daily", "Weekly", "Fortnightly", "Monthly", "Custom"];
const products = ["Micro Personal Loan", "Quick Personal Loan", "Emergency Loan"];
const interestMethods: InterestMethod[] = ["Flat", "Reducing Balance"];
const adjustments: DayAdjustment[] = ["No adjustment", "Next working day", "Previous working day"];
const roundingMethods: RoundingMethod[] = ["Nearest rupee", "Round up", "Round down"];
const relationships = ["Spouse", "Parent", "Sibling", "Friend"];
const verificationStatuses = ["Pending", "Verified"];
const memberPageSize = 12;

type Choice = { label: string; value: string };
type GuarantorDocument = { name: string; type: string; size: number; category: string };
type MemberDocument = { label: string; key: string; image: boolean };
type MemberFileLink = { url?: string; error?: string };
type LoanForm = {
  purpose: string;
  product: string;
  amount: string;
  duration: string;
  annualRate: string;
  processingFee: string;
  insuranceCharge: string;
  otherCharges: string;
  frequency: RepaymentFrequency;
  applicationDate: string;
  loanOfficer: string;
  remarks: string;
  method: InterestMethod;
  penaltyAmount: string;
  customIntervalDays: string;
  gracePeriodDays: string;
  nonWorkingDayAdjustment: DayAdjustment;
  roundingMethod: RoundingMethod;
  guarantorName: string;
  guarantorRelationship: string;
  guarantorMobile: string;
  guarantorAddress: string;
  identityVerificationStatus: string;
};

function localDate(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function createInitialForm(): LoanForm {
  return {
    purpose: "Working capital",
    product: products[0],
    amount: "0",
    duration: "0",
    annualRate: "0",
    processingFee: "0",
    insuranceCharge: "0",
    otherCharges: "0",
    frequency: "Daily",
    applicationDate: localDate(),
    loanOfficer: "Admin",
    remarks: "",
    method: "Flat",
    penaltyAmount: "0",
    customIntervalDays: "1",
    gracePeriodDays: "0",
    nonWorkingDayAdjustment: "Next working day",
    roundingMethod: "Nearest rupee",
    guarantorName: "",
    guarantorRelationship: "",
    guarantorMobile: "",
    guarantorAddress: "",
    identityVerificationStatus: "Pending",
  };
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

function getMemberAddress(member: MemberRecord) {
  return member.present_address ?? "";
}

function getMemberDocuments(member: MemberRecord): MemberDocument[] {
  const entries: MemberDocument[] = [
    ...(member.photograph_reference
      ? [{ label: "Member photograph", key: member.photograph_reference, image: true }]
      : []),
    ...(member.id_proof_reference
      ? [{ label: "ID proof", key: member.id_proof_reference, image: false }]
      : []),
    ...(member.kyc_document_references ?? []).map((key, index) => ({
      label: `Member document ${index + 1}`,
      key,
      image: false,
    })),
  ];
  return entries.filter((item, index) => entries.findIndex((candidate) => candidate.key === item.key) === index);
}

function Field({
  label,
  value,
  onChangeText,
  keyboardType = "default",
  multiline = false,
  placeholder,
  editable = true,
  autoCapitalize,
  fullWidth = false,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?: TextInputProps["keyboardType"];
  multiline?: boolean;
  placeholder?: string;
  editable?: boolean;
  autoCapitalize?: TextInputProps["autoCapitalize"];
  fullWidth?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.fieldWrap, fullWidth && styles.fullWidth]}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.input, focused && styles.focused, multiline && styles.multiline, !editable && styles.readonly]}
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        multiline={multiline}
        editable={editable}
        autoCapitalize={autoCapitalize}
        textAlignVertical={multiline ? "top" : "center"}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
      />
    </View>
  );
}

function ChoiceField({
  label,
  value,
  options,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  options: Choice[];
  placeholder: string;
  onChange: (value: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  const selectedLabel = options.find((option) => option.value === value)?.label;

  return (
    <>
      <View style={styles.fieldWrap}>
        <Text style={styles.label}>{label}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${selectedLabel ?? placeholder}`}
          onPress={() => setVisible(true)}
          style={[styles.input, styles.choiceButton]}
        >
          <Text style={[styles.choiceText, !selectedLabel && styles.placeholder]}>
            {selectedLabel ?? placeholder}
          </Text>
          <Text style={styles.choiceChevron}>⌄</Text>
        </Pressable>
      </View>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{label}</Text>
            <ScrollView>
              {options.map((option) => (
                <Pressable
                  key={option.value}
                  accessibilityRole="button"
                  onPress={() => {
                    onChange(option.value);
                    setVisible(false);
                  }}
                  style={styles.modalOption}
                >
                  <Text style={styles.modalOptionText}>{option.label}</Text>
                  {value === option.value ? <Text style={styles.modalCheck}>✓</Text> : null}
                </Pressable>
              ))}
            </ScrollView>
            <Pressable accessibilityRole="button" onPress={() => setVisible(false)} style={styles.modalClose}>
              <Text style={styles.modalCloseText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

function Section({
  number,
  title,
  description,
  children,
}: {
  number: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeading}>
        <Text style={styles.sectionNumber}>{number}</Text>
        <View style={styles.sectionHeadingCopy}>
          <Text style={styles.sectionTitle}>{title}</Text>
          {description ? <Text style={styles.sectionDescription}>{description}</Text> : null}
        </View>
      </View>
      <View style={styles.formGrid}>{children}</View>
    </View>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summaryRow}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{value || "—"}</Text>
    </View>
  );
}

export default function NewLoanApplicationScreen() {
  const { user } = useAuth();
  const canCreate = Boolean(
    user?.permissions.includes("personal_loans.create") &&
    user.permissions.includes("members.read"),
  );
  const canDownloadMemberFiles = Boolean(user?.permissions.includes("member_files.download"));
  const [step, setStep] = useState(0);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [step]);
  const [form, setForm] = useState<LoanForm>(createInitialForm);
  const [memberQuery, setMemberQuery] = useState("");
  const [members, setMembers] = useState<MemberSummary[]>([]);
  const [memberTotal, setMemberTotal] = useState(0);
  const [memberTotalPages, setMemberTotalPages] = useState(1);
  const [memberPage, setMemberPage] = useState(1);
  const [member, setMember] = useState<MemberRecord | null>(null);
  const [searching, setSearching] = useState(false);
  const [loadingMember, setLoadingMember] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [loanOfficers, setLoanOfficers] = useState<{ id: string; name: string; employeeNumber?: string }[]>([]);
  const [loanOfficersError, setLoanOfficersError] = useState<string | null>(null);
  const [memberPhoto, setMemberPhoto] = useState<{
    memberId: string;
    url?: string;
    error?: string;
  } | null>(null);
  const [memberFileState, setMemberFileState] = useState<{
    memberId: string;
    documentKey: string;
    links: Record<string, MemberFileLink>;
  } | null>(null);
  const [guarantorDocuments, setGuarantorDocuments] = useState<GuarantorDocument[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [draftId, setDraftId] = useState<string | undefined>();
  const [savedId, setSavedId] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const memberName = member ? `${member.first_name} ${member.last_name}`.trim() : "";
  const memberAddress = member ? getMemberAddress(member) : "";
  const memberDocuments = useMemo(() => member ? getMemberDocuments(member) : [], [member]);
  const memberDocumentKey = memberDocuments.map((document) => document.key).join("|");
  const memberPhotoUrl = member && memberPhoto?.memberId === member.id ? memberPhoto.url ?? null : null;
  const memberPhotoError = member && memberPhoto?.memberId === member.id ? memberPhoto.error ?? null : null;
  const memberFileLinks = member && memberFileState?.memberId === member.id &&
    memberFileState.documentKey === memberDocumentKey
    ? memberFileState.links
    : {};
  const amount = Number(form.amount);
  const duration = Number(form.duration);
  const annualRate = Number(form.annualRate);
  const processingFee = Number(form.processingFee);
  const insuranceCharge = Number(form.insuranceCharge);
  const otherCharges = Number(form.otherCharges);
  const penaltyAmount = Number(form.penaltyAmount);
  const customIntervalDays = Number(form.customIntervalDays);
  const gracePeriodDays = Number(form.gracePeriodDays);
  const numberOfInstalments = getInstallmentCount(duration, form.frequency, customIntervalDays);
  const firstRepaymentDate = getNextRepaymentDate(
    form.applicationDate,
    form.frequency,
    customIntervalDays,
  );
  const estimate = calculateApplicationRepayment({
    principal: Number.isFinite(amount) && amount >= 0 && amount <= 999999999999.99 ? amount : 0,
    annualRate: Number.isFinite(annualRate) && annualRate >= 0 && annualRate <= 1000 ? annualRate : 0,
    numberOfInstalments,
    frequency: form.frequency,
    customIntervalDays,
    method: form.method,
    processingFee: Number.isFinite(processingFee) ? processingFee : 0,
    additionalCharges: (Number.isFinite(insuranceCharge) ? insuranceCharge : 0) +
      (Number.isFinite(otherCharges) ? otherCharges : 0),
    firstRepaymentDate,
    roundingMethod: form.roundingMethod,
    nonWorkingDayAdjustment: form.nonWorkingDayAdjustment,
  });
  const totalFees = processingFee + insuranceCharge + otherCharges;

  useEffect(() => {
    if (!canCreate) return;
    let active = true;
    void loanAgentApi.loanOfficers()
      .then(({ employees }) => {
        if (active) setLoanOfficers(employees);
      })
      .catch((reason: unknown) => {
        if (active) {
          setLoanOfficersError(reason instanceof Error ? reason.message : "Could not load active employees.");
        }
      });
    return () => {
      active = false;
    };
  }, [canCreate]);

  useEffect(() => {
    let active = true;
    const photograph = member?.photograph_reference;
    if (!member || !photograph || !canDownloadMemberFiles) return () => { active = false; };
    void agentMemberApi.getFileUrl(member.id, photograph, true)
      .then(({ url }) => {
        if (active) setMemberPhoto({ memberId: member.id, url });
      })
      .catch((reason: unknown) => {
        if (active) {
          setMemberPhoto({
            memberId: member.id,
            error: reason instanceof Error ? reason.message : "Could not load the member photo.",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [member, canDownloadMemberFiles]);

  useEffect(() => {
    let active = true;
    if (step !== 5 || !member || !memberDocuments.length || !canDownloadMemberFiles) {
      return () => { active = false; };
    }
    void Promise.all(memberDocuments.map(async (document) => {
      try {
        const result = await agentMemberApi.getFileUrl(member.id, document.key, true);
        return [document.key, { url: result.url }] as const;
      } catch (reason) {
        return [document.key, {
          error: reason instanceof Error ? reason.message : `Could not load ${document.label.toLowerCase()}.`,
        }] as const;
      }
    })).then((entries) => {
      if (active) {
        setMemberFileState({
          memberId: member.id,
          documentKey: memberDocumentKey,
          links: Object.fromEntries(entries),
        });
      }
    });
    return () => {
      active = false;
    };
  }, [step, member, memberDocumentKey, canDownloadMemberFiles, memberDocuments]);

  const update = <K extends keyof LoanForm>(key: K, value: LoanForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors([]);
  };

  const searchMembers = async (page = 1) => {
    setSearching(true);
    setSearchError(null);
    try {
      const response = await agentMemberApi.search(memberQuery.trim(), page, memberPageSize);
      setMembers(response.data);
      setMemberTotal(response.total);
      setMemberTotalPages(response.total_pages);
      setMemberPage(response.page);
    } catch (reason) {
      setSearchError(reason instanceof Error ? reason.message : "Could not search members.");
    } finally {
      setSearching(false);
    }
  };

  const chooseMember = async (summary: MemberSummary) => {
    setLoadingMember(true);
    setMemberError(null);
    setMember(null);
    setMemberPhoto(null);
    setMemberFileState(null);
    try {
      const result = await agentMemberApi.get(summary.id);
      setMember(result.member);
      setMembers([]);
      setMemberQuery(`${summary.member_number} — ${summary.first_name} ${summary.last_name}`);
    } catch (reason) {
      setMemberError(reason instanceof Error ? reason.message : "Could not load the selected member.");
    } finally {
      setLoadingMember(false);
    }
  };

  const pickGuarantorDocuments = async () => {
    setErrors([]);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: false,
        multiple: true,
      });
      if (result.canceled) return;
      const remaining = 20 - guarantorDocuments.length;
      if (result.assets.length > remaining) {
        setErrors([`You can add at most 20 supporting files. Select ${Math.max(0, remaining)} fewer file(s).`]);
        return;
      }
      setGuarantorDocuments((current) => [
        ...current,
        ...result.assets.map((asset) => ({
          name: asset.name,
          type: asset.mimeType ?? "",
          size: asset.size ?? 0,
          category: "supporting_documents",
        })),
      ]);
    } catch (reason) {
      setErrors([reason instanceof Error ? reason.message : "Could not open the document picker."]);
    }
  };

  const openMemberFile = async (document: MemberDocument) => {
    const url = memberFileLinks[document.key]?.url;
    if (!url) return;
    try {
      await Linking.openURL(url);
    } catch {
      setMemberFileState((current) => current
        ? {
            ...current,
            links: {
              ...current.links,
              [document.key]: { error: "Could not open this member document." },
            },
          }
        : current);
    }
  };

  const validateStep = () => {
    const nextErrors: string[] = [];
    if (step === 0 && !member) {
      nextErrors.push("Search for and select a member before continuing.");
    }
    if (step === 1) {
      if (!Number.isFinite(amount) || amount < 1000 || amount > 999999999999.99) {
        nextErrors.push("Loan amount must be between ₹1,000 and ₹999,999,999,999.99.");
      }
      if (!form.purpose.trim()) nextErrors.push("Enter the purpose of the loan.");
      if (!Number.isInteger(duration) || duration < 1 || duration > 1200) {
        nextErrors.push(`Loan duration must be a whole number of at least one ${getDurationUnit(form.frequency).toLowerCase().replace(/s$/, "")} (maximum 1,200).`);
      }
      if (!isValidDate(form.applicationDate)) nextErrors.push("Enter a valid application date.");
      if (form.frequency === "Custom" &&
        (!Number.isInteger(customIntervalDays) || customIntervalDays < 1 || customIntervalDays > 365)) {
        nextErrors.push("Custom collection interval must be a whole number between 1 and 365 days.");
      }
    }
    if (step === 2) {
      if (!Number.isFinite(annualRate) || annualRate < 0 || annualRate > 1000) {
        nextErrors.push("Interest rate must be between 0 and 1,000 percent.");
      }
      if (![processingFee, insuranceCharge, otherCharges].every((value) => Number.isFinite(value) && value >= 0)) {
        nextErrors.push("Fees and charges must be zero or a positive amount.");
      }
      if (!form.penaltyAmount.trim() || !Number.isFinite(penaltyAmount) || penaltyAmount < 0) {
        nextErrors.push("Penalty amount must be zero or a positive amount.");
      }
    }
    if (step === 3) {
      if (!firstRepaymentDate || !isValidDate(firstRepaymentDate)) {
        nextErrors.push("Enter a valid application date and collection frequency to calculate the first repayment date.");
      }
      if (!Number.isInteger(gracePeriodDays) || gracePeriodDays < 0) {
        nextErrors.push("Grace period must be a whole number of zero or more days.");
      }
    }
    setErrors(nextErrors);
    return nextErrors.length === 0;
  };

  const selectedOfficer = loanOfficers.find(officer => officer.id === form.loanOfficer);

  const buildApplication = (): NewPersonalLoanApplication => {
    if (!member) throw new Error("Select a member before saving the application.");
    return {
      loanType: "Personal",
      memberRecordId: member.id,
      applicantName: memberName,
      memberId: member.member_number,
      mobileNumber: member.mobile_number,
      branch: member.branch_name || "Default Branch",
      requestedAmount: amount,
      purpose: form.purpose.trim(),
      applicationDate: form.applicationDate,
      assignedEmployee: selectedOfficer?.name ?? "Admin",
      assignedEmployeeId: selectedOfficer?.id,
      member: {
        registrationDate: member.registration_date ?? "",
        address: memberAddress,
      },
      loan: {
        product: form.product,
        duration,
        durationUnit: getDurationUnit(form.frequency),
        remarks: form.remarks,
      },
      interest: {
        method: form.method,
        annualRate,
        processingFee,
        insuranceCharge,
        otherCharges,
        penaltyAmount,
        estimatedInterest: estimate.totalInterest,
        estimatedTotalRepayment: estimate.totalRepayment,
        estimatedInstalment: estimate.instalment,
      },
      repayment: {
        frequency: form.frequency,
        ...(form.frequency === "Custom" ? { customIntervalDays } : {}),
        firstRepaymentDate,
        numberOfInstalments,
        gracePeriod: `${gracePeriodDays} days`,
        nonWorkingDayAdjustment: form.nonWorkingDayAdjustment,
        roundingMethod: form.roundingMethod,
      },
      guarantor: {
        name: form.guarantorName,
        relationship: form.guarantorRelationship,
        mobileNumber: form.guarantorMobile,
        address: form.guarantorAddress,
        identityVerificationStatus: form.identityVerificationStatus,
      },
      documents: guarantorDocuments,
    };
  };

  const saveApplication = async (status: "Draft" | "Pending Verification") => {
    if (busy || submitted) return;
    if (!validateStep()) return;
    setBusy(true);
    setErrors([]);
    try {
      const { application } = await loanAgentApi.saveApplication(
        buildApplication(),
        status,
        draftId,
      );
      setDraftId(application.id);
      setSavedId(application.id);
      if (status === "Pending Verification") setSubmitted(true);
    } catch (reason) {
      setErrors([reason instanceof Error ? reason.message : "Could not save the loan application."]);
    } finally {
      setBusy(false);
    }
  };

  const resetApplication = () => {
    setStep(0);
    setForm(createInitialForm());
    setMemberQuery("");
    setMembers([]);
    setMember(null);
    setMemberTotal(0);
    setMemberTotalPages(1);
    setMemberPage(1);
    setSearchError(null);
    setMemberError(null);
    setMemberPhoto(null);
    setMemberFileState(null);
    setGuarantorDocuments([]);
    setErrors([]);
    setDraftId(undefined);
    setSavedId(null);
    setSubmitted(false);
  };

  const next = () => {
    if (!validateStep()) return;
    setStep((current) => Math.min(steps.length - 1, current + 1));
  };

  const previous = () => {
    setErrors([]);
    setStep((current) => Math.max(0, current - 1));
  };

  const officerOptions: Choice[] = [
    { label: "Admin (default)", value: "Admin" },
    ...loanOfficers.map((officer) => ({ label: officer.employeeNumber ? `${officer.name} · ${officer.employeeNumber}` : officer.name, value: officer.id })),
  ];
  const frequencyOptions = frequencies.map((value) => ({
    label: value === "Custom" ? "Custom interval (days)" : value,
    value,
  }));
  const durationUnit = getDurationUnit(form.frequency).toLowerCase();
  const summaryItems: [string, string][] = [
    ["Applicant", memberName],
    ["Member ID", member?.member_number ?? ""],
    ["Mobile number", member?.mobile_number ?? ""],
    ["Branch", member?.branch_name ?? ""],
    ["Registration date", member?.registration_date ?? ""],
    ["Member status", member?.registration_status ?? member?.status ?? ""],
    ["Member address", memberAddress],
    ["Product", form.product],
    ["Loan purpose", form.purpose],
    ["Requested principal", formatCurrency(amount)],
    ["Loan duration", `${duration} ${durationUnit}`],
    ["Collection frequency", form.frequency === "Custom" ? `Custom, every ${customIntervalDays} days` : form.frequency],
    ["Number of instalments", String(numberOfInstalments)],
    ["Interest method", form.method],
    ["Annual rate", `${annualRate}%`],
    ["Total interest", formatCurrency(estimate.totalInterest)],
    ["Total repayment", formatCurrency(estimate.totalRepayment)],
    ["Estimated instalment", formatCurrency(estimate.instalment)],
    ["Processing fee", formatCurrency(processingFee)],
    ["Insurance charge", formatCurrency(insuranceCharge)],
    ["Other charges", formatCurrency(otherCharges)],
    ["Total fees and charges", formatCurrency(totalFees)],
    ["Net disbursement", formatCurrency(estimate.netDisbursement)],
    ["Penalty per overdue period", formatCurrency(penaltyAmount)],
    ["Application date", form.applicationDate],
    ["Assigned loan officer", officerOptions.find(option => option.value === form.loanOfficer)?.label ?? "Admin"],
    ["First repayment date", firstRepaymentDate],
    ["Grace period", `${gracePeriodDays} days`],
    ["Non-working day adjustment", form.nonWorkingDayAdjustment],
    ["Instalment rounding", form.roundingMethod],
    ["Guarantor", form.guarantorName],
    ["Guarantor relationship", form.guarantorRelationship],
    ["Guarantor mobile", form.guarantorMobile],
    ["Guarantor address", form.guarantorAddress],
    ["Guarantor verification", form.identityVerificationStatus],
    ["Remarks", form.remarks],
    ["Supporting document file names", guarantorDocuments.map((document) => document.name).join(", ") || "None selected"],
  ];

  if (!canCreate) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Text style={styles.title}>Permission required</Text>
          <Text style={styles.subtitle}>Creating a loan application requires members.read and personal_loans.create.</Text>
          <ActionButton label="Back" variant="secondary" onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <PageHeader title="New loan application" />
        <View style={styles.stepper}>
          {steps.map((name, index) => (
            <Pressable
              key={name}
              accessibilityLabel={`Step ${index + 1}, ${name}`}
              accessibilityRole="button"
              accessibilityState={{ selected: index === step, disabled: index > step || busy }}
              disabled={index > step || busy}
              onPress={() => {
                setErrors([]);
                setStep(index);
              }}
              style={[styles.stepChip, index === step && styles.stepChipActive, index < step && styles.stepChipComplete]}
            >
              <Text style={[styles.stepNumber, (index <= step) && styles.stepNumberActive]}>
                {index < step ? "✓" : String(index + 1)}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.stepHeading}>
          <Text style={styles.stepCount}>STEP {step + 1} OF {steps.length}</Text>
          <Text style={styles.stepTitle}>{steps[step]}</Text>
          <Text style={styles.sectionDescription}>
            {[
              "Select the registered member and confirm their profile.",
              "Choose the loan product, amount and collection schedule.",
              "Configure interest, fees and penalty conditions.",
              "Set the repayment schedule and instalment rounding.",
              "Capture guarantor information and verification status.",
              "Review the selected member documents and optional guarantor file metadata.",
              "Review all details before submitting the application.",
            ][step]}
          </Text>
        </View>

        {step === 0 ? (
          <Section number="01" title="Select a member">
            <Field
              label="Member ID, name or phone"
              value={memberQuery}
              onChangeText={(value) => {
                setMemberQuery(value);
                setSearchError(null);
              }}
              placeholder="Search members"
              fullWidth
            />
            <Pressable
              accessibilityRole="button"
              disabled={searching}
              onPress={() => void searchMembers(1)}
              style={[styles.primaryButton, styles.searchButton]}
            >
              {searching ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryButtonText}>Search members</Text>}
            </Pressable>
            {searchError ? <Text accessibilityRole="alert" style={[styles.error, styles.fullWidth]}>{searchError}</Text> : null}
            {memberError ? <Text accessibilityRole="alert" style={[styles.error, styles.fullWidth]}>{memberError}</Text> : null}
            {members.map((item) => (
              <Pressable
                key={item.id}
                disabled={loadingMember}
                onPress={() => void chooseMember(item)}
                style={styles.memberOption}
              >
                <Text style={styles.memberName}>{item.first_name} {item.last_name}</Text>
                <Text style={styles.meta}>{item.member_number} · {item.mobile_number} · {item.branch_name}</Text>
              </Pressable>
            ))}
            {loadingMember ? <ActivityIndicator color={colors.primary} style={styles.loading} /> : null}
            {members.length > 0 ? (
              <View style={[styles.pagination, styles.fullWidth]}>
                <Text style={styles.meta}>{memberTotal} members · Page {memberPage} of {memberTotalPages}</Text>
                <View style={styles.paginationButtons}>
                  <Pressable
                    disabled={searching || memberPage <= 1}
                    onPress={() => void searchMembers(memberPage - 1)}
                    style={[styles.secondaryButton, (searching || memberPage <= 1) && styles.disabled]}
                  >
                    <Text style={styles.secondaryButtonText}>Previous</Text>
                  </Pressable>
                  <Pressable
                    disabled={searching || memberPage >= memberTotalPages}
                    onPress={() => void searchMembers(memberPage + 1)}
                    style={[styles.secondaryButton, (searching || memberPage >= memberTotalPages) && styles.disabled]}
                  >
                    <Text style={styles.secondaryButtonText}>Next</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
            {member ? (
              <View style={[styles.memberProfile, styles.fullWidth]}>
                <View style={styles.profileAvatar}>
                  {memberPhotoUrl
                    ? <Image source={{ uri: memberPhotoUrl }} onError={() => {
                      if (member) {
                        setMemberPhoto({ memberId: member.id, error: "Could not display the member photo." });
                      }
                    }} style={styles.profileImage} />
                    : <Text style={styles.avatarText}>{member.first_name.slice(0, 1)}{member.last_name.slice(0, 1)}</Text>}
                </View>
                <View style={styles.profileInfo}>
                  <Text style={styles.profileEyebrow}>SELECTED MEMBER · {member.registration_status ?? member.status}</Text>
                  <Text style={styles.profileName}>{memberName}</Text>
                  <SummaryRow label="Member ID" value={member.member_number} />
                  <SummaryRow label="Phone" value={member.mobile_number} />
                  <SummaryRow label="Branch" value={member.branch_name} />
                  <SummaryRow label="Registered" value={member.registration_date ?? ""} />
                  <SummaryRow label="Address" value={memberAddress} />
                  {memberPhotoError ? <Text style={styles.error}>{memberPhotoError}</Text> : null}
                  {!canDownloadMemberFiles && member.photograph_reference
                    ? <Text style={styles.meta}>member_files.download permission is required to preview member files.</Text>
                    : null}
                  <Pressable accessibilityRole="button" onPress={() => {
                    setMember(null);
                    setMemberQuery("");
                    setMemberFileState(null);
                    setMemberPhoto(null);
                  }}>
                    <Text style={styles.linkText}>Change member</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
            {!members.length && !member && !searching && !searchError
              ? <Text style={[styles.hint, styles.fullWidth]}>Search for a registered member to view matching profiles.</Text>
              : null}
          </Section>
        ) : null}

        {step === 1 ? (
          <>
            <Section number="02" title="Loan information">
              <ChoiceField
                label="Loan product"
                value={form.product}
                options={products.map((value) => ({ label: value, value }))}
                placeholder="Select loan product"
                onChange={(value) => update("product", value)}
              />
              <Field label="Loan purpose" value={form.purpose} onChangeText={(value) => update("purpose", value)} multiline fullWidth />
            </Section>
            <Section number="03" title="Repayment configuration">
              <Field label="Loan amount (₹)" value={form.amount} onChangeText={(value) => update("amount", value)} keyboardType="decimal-pad" placeholder="Minimum ₹1,000" />
              <ChoiceField
                label="Collection frequency"
                value={form.frequency}
                options={frequencyOptions}
                placeholder="Select frequency"
                onChange={(value) => update("frequency", value as RepaymentFrequency)}
              />
              <Field label={`Loan duration (${durationUnit})`} value={form.duration} onChangeText={(value) => update("duration", value)} keyboardType="number-pad" />
              {form.frequency === "Custom" ? (
                <Field label="Custom collection interval (days)" value={form.customIntervalDays} onChangeText={(value) => update("customIntervalDays", value)} keyboardType="number-pad" />
              ) : null}
              <View style={[styles.estimateCard, styles.fullWidth]}>
                <View style={styles.estimateHeading}>
                  <Text style={styles.estimateTitle}>Auto-calculated instalments</Text>
                  <Text style={styles.estimateBadge}>Automatic</Text>
                </View>
                <Text style={styles.estimateCount}>{numberOfInstalments || "—"}</Text>
                <Text style={styles.meta}>Total instalments · {form.frequency === "Custom" ? `every ${customIntervalDays} days` : `one collection ${form.frequency.toLowerCase()}`}</Text>
                <SummaryRow
                  label="Principal per instalment"
                  value={numberOfInstalments && amount >= 1000 ? formatCurrency(amount / numberOfInstalments) : "—"}
                />
                <Text style={styles.hint}>Excluding interest and other applicable charges.</Text>
              </View>
            </Section>
            <Section number="04" title="Additional details">
              <Field label="Application date" value={form.applicationDate} onChangeText={(value) => update("applicationDate", value)} placeholder="YYYY-MM-DD" />
              <ChoiceField
                label="Loan officer"
                value={form.loanOfficer}
                options={officerOptions}
                placeholder="Select loan officer"
                onChange={(value) => update("loanOfficer", value)}
              />
              {loanOfficersError ? <Text style={[styles.error, styles.fullWidth]}>Could not load active employees: {loanOfficersError}. Admin remains the default officer.</Text> : null}
              <Field label="Remarks" value={form.remarks} onChangeText={(value) => update("remarks", value)} multiline fullWidth />
            </Section>
          </>
        ) : null}

        {step === 2 ? (
          <View style={styles.stepLayout}>
            <Section number="05" title="Interest & charges" description="Choose the interest method and enter applicable fees.">
              <ChoiceField
                label="Interest method"
                value={form.method}
                options={interestMethods.map((value) => ({ label: value, value }))}
                placeholder="Select interest method"
                onChange={(value) => update("method", value as InterestMethod)}
              />
              <Field label="Annual interest rate (%)" value={form.annualRate} onChangeText={(value) => update("annualRate", value)} keyboardType="decimal-pad" />
              <Field label="Processing fee (₹)" value={form.processingFee} onChangeText={(value) => update("processingFee", value)} keyboardType="decimal-pad" />
              <Field label="Insurance charge (₹)" value={form.insuranceCharge} onChangeText={(value) => update("insuranceCharge", value)} keyboardType="decimal-pad" />
              <Field label="Other charges (₹)" value={form.otherCharges} onChangeText={(value) => update("otherCharges", value)} keyboardType="decimal-pad" />
              <Field label="Penalty per overdue period (₹)" value={form.penaltyAmount} onChangeText={(value) => update("penaltyAmount", value)} keyboardType="decimal-pad" fullWidth />
              <Text style={[styles.hint, styles.fullWidth]}>Charged once for each full {form.frequency === "Custom" ? `${customIntervalDays}-day period` : `${form.frequency.toLowerCase().replace(/ly$/, "")} period`} elapsed after an instalment grace period.</Text>
            </Section>
            <View style={styles.estimatePanel}>
              <Text style={styles.panelEyebrow}>LIVE ESTIMATE</Text>
              <Text style={styles.estimateCaption}>Estimated instalment</Text>
              <Text style={styles.panelAmount}>{formatCurrency(estimate.instalment)}</Text>
              <SummaryRow label="Interest method" value={form.method} />
              <SummaryRow label="Total interest" value={formatCurrency(estimate.totalInterest)} />
              <SummaryRow label="Total repayment" value={formatCurrency(estimate.totalRepayment)} />
              <SummaryRow label="Fees & charges" value={formatCurrency(totalFees)} />
              <SummaryRow label="Net disbursement" value={formatCurrency(estimate.netDisbursement)} />
              <Text style={styles.hint}>Estimate updates with the amount, interest, and collection terms.</Text>
            </View>
          </View>
        ) : null}

        {step === 3 ? (
          <View style={styles.stepLayout}>
            <Section number="06" title="Repayment schedule" description="Set grace and rounding rules; due dates are calculated automatically.">
              <Field label="First repayment date" value={firstRepaymentDate} onChangeText={() => {}} editable={false} />
              <Field label="Grace period (days)" value={form.gracePeriodDays} onChangeText={(value) => update("gracePeriodDays", value)} keyboardType="number-pad" />
              <ChoiceField
                label="Non-working day adjustment"
                value={form.nonWorkingDayAdjustment}
                options={adjustments.map((value) => ({ label: value, value }))}
                placeholder="Select adjustment"
                onChange={(value) => update("nonWorkingDayAdjustment", value as DayAdjustment)}
              />
              <ChoiceField
                label="Instalment rounding method"
                value={form.roundingMethod}
                options={roundingMethods.map((value) => ({ label: value, value }))}
                placeholder="Select rounding"
                onChange={(value) => update("roundingMethod", value as RoundingMethod)}
              />
            </Section>
            <View style={styles.estimatePanel}>
              <Text style={styles.panelEyebrow}>SCHEDULE PREVIEW</Text>
              <Text style={styles.panelAmount}>{numberOfInstalments || "—"} <Text style={styles.panelUnit}>instalments</Text></Text>
              <SummaryRow label="Collection frequency" value={form.frequency} />
              <SummaryRow label="First due date" value={estimate.schedule[0]?.date ?? firstRepaymentDate} />
              <SummaryRow label="Final due date" value={estimate.schedule.at(-1)?.date ?? "—"} />
              <SummaryRow label="Regular instalment" value={formatCurrency(estimate.instalment)} />
              <Text style={styles.hint}>Dates reflect the selected collection frequency and day adjustment.</Text>
            </View>
          </View>
        ) : null}

        {step === 4 ? (
          <View style={styles.stepLayout}>
            <Section number="07" title="Guarantor information" description="Add a contact who can support this application if needed.">
              <Field label="Guarantor name" value={form.guarantorName} onChangeText={(value) => update("guarantorName", value)} />
              <ChoiceField
                label="Relationship"
                value={form.guarantorRelationship}
                options={[
                  { label: "Select relationship", value: "" },
                  ...relationships.map((value) => ({ label: value, value })),
                ]}
                placeholder="Select relationship"
                onChange={(value) => update("guarantorRelationship", value)}
              />
              <Field label="Guarantor mobile number" value={form.guarantorMobile} onChangeText={(value) => update("guarantorMobile", value)} keyboardType="phone-pad" />
              <Field label="Address" value={form.guarantorAddress} onChangeText={(value) => update("guarantorAddress", value)} multiline />
              <ChoiceField
                label="Identity verification status"
                value={form.identityVerificationStatus}
                options={verificationStatuses.map((value) => ({ label: value, value }))}
                placeholder="Select verification status"
                onChange={(value) => update("identityVerificationStatus", value)}
              />
              <Pressable accessibilityRole="button" onPress={() => void pickGuarantorDocuments()} style={[styles.fileButton, styles.fullWidth]}>
                <Text style={styles.label}>Additional guarantor documents</Text>
                <Text style={styles.fileText}>Tap to select PDF or image files · metadata only</Text>
              </Pressable>
              {guarantorDocuments.map((document, index) => (
                <View key={`${document.name}-${index}`} style={[styles.fileRow, styles.fullWidth]}>
                  <View style={styles.fileInfo}>
                    <Text style={styles.fileName} numberOfLines={1}>{document.name}</Text>
                    <Text style={styles.meta}>{document.type || "Unknown type"} · {document.size} bytes · not uploaded</Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${document.name}`}
                    onPress={() => setGuarantorDocuments((current) => current.filter((_, fileIndex) => fileIndex !== index))}
                    style={styles.removeFile}
                  >
                    <Text style={styles.removeFileText}>Remove</Text>
                  </Pressable>
                </View>
              ))}
            </Section>
            <View style={styles.notePanel}>
              <Text style={styles.panelEyebrow}>GUARANTOR CHECKLIST</Text>
              <Text style={styles.sectionTitle}>Confirm the contact details</Text>
              <Text style={styles.sectionDescription}>Selected files are recorded as metadata only; their contents are not uploaded.</Text>
              <SummaryRow label="Identity verification" value="Required before approval" />
            </View>
          </View>
        ) : null}

        {step === 5 ? (
          <Section number="08" title="Member document repository" description="These files are reused from member registration and do not need to be uploaded again.">
            <View style={[styles.documentsIntro, styles.fullWidth]}>
              <Text style={styles.documentCount}>{memberDocuments.length} file{memberDocuments.length === 1 ? "" : "s"} on file</Text>
              {guarantorDocuments.length
                ? <Text style={styles.meta}>{guarantorDocuments.length} optional guarantor file name(s) selected. Contents are not uploaded.</Text>
                : null}
            </View>
            {!member ? <Text style={[styles.error, styles.fullWidth]}>Select a member before viewing their documents.</Text> : null}
            {member && memberDocuments.length === 0
              ? <Text style={[styles.hint, styles.fullWidth]}>No photograph or supporting documents are saved on this member profile.</Text>
              : null}
            {member && memberDocuments.length > 0 && !canDownloadMemberFiles
              ? <Text style={[styles.hint, styles.fullWidth]}>Your account needs member_files.download permission to preview or open the saved member files.</Text>
              : null}
            {member && canDownloadMemberFiles ? memberDocuments.map((document) => {
              const file = memberFileLinks[document.key];
              return (
                <View key={document.key} style={[styles.memberDocument, styles.fullWidth]}>
                  <View style={styles.documentIcon}>
                    {document.image ? <Text style={styles.documentIconText}>IMG</Text> : <Text style={styles.documentIconText}>PDF</Text>}
                  </View>
                  <View style={styles.fileInfo}>
                    <Text style={styles.fileName}>{document.label}</Text>
                    <Text style={styles.meta} numberOfLines={1}>{file?.error ?? document.key.split("/").at(-1)}</Text>
                    {file?.url ? (
                      <Pressable accessibilityRole="button" onPress={() => void openMemberFile(document)}>
                        <Text style={styles.linkText}>Open member document</Text>
                      </Pressable>
                    ) : !file?.error ? (
                      <ActivityIndicator color={colors.primary} style={styles.documentLoader} />
                    ) : null}
                  </View>
                  {document.image && file?.url ? (
                    <Image source={{ uri: file.url }} style={styles.documentThumbnail} resizeMode="cover" />
                  ) : null}
                </View>
              );
            }) : null}
          </Section>
        ) : null}

        {step === 6 ? (
          <>
            <View style={styles.reviewHero}>
              <Text style={styles.panelEyebrow}>PERSONAL LOAN · FINAL REVIEW</Text>
              <Text style={styles.reviewName}>{memberName || "Loan applicant"}</Text>
              <Text style={styles.reviewMeta}>{member?.member_number ?? "Member"} · {form.product} · {form.method} interest</Text>
              <View style={styles.reviewAmount}>
                <Text style={styles.panelEyebrow}>ESTIMATED TOTAL REPAYMENT</Text>
                <Text style={styles.panelAmount}>{formatCurrency(estimate.totalRepayment)}</Text>
                <Text style={styles.reviewMeta}>{numberOfInstalments || "—"} instalments · {form.frequency}</Text>
              </View>
            </View>
            <View style={styles.summaryHighlights}>
              <View style={styles.highlight}><Text style={styles.meta}>Principal amount</Text><Text style={styles.highlightValue}>{formatCurrency(amount)}</Text></View>
              <View style={styles.highlight}><Text style={styles.meta}>Total interest</Text><Text style={styles.highlightValue}>{formatCurrency(estimate.totalInterest)}</Text></View>
              <View style={styles.highlight}><Text style={styles.meta}>Instalment</Text><Text style={styles.highlightValue}>{formatCurrency(estimate.instalment)}</Text></View>
              <View style={styles.highlight}><Text style={styles.meta}>Fees & charges</Text><Text style={styles.highlightValue}>{formatCurrency(totalFees)}</Text></View>
            </View>
            <Section number="01" title="Application summary">
              <View style={[styles.summaryList, styles.fullWidth]}>
                {summaryItems.map(([label, value]) => <SummaryRow key={label} label={label} value={value} />)}
              </View>
            </Section>
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Repayment schedule</Text>
              <Text style={styles.sectionDescription}>{estimate.schedule.length} scheduled payments · First due {estimate.schedule[0]?.date ?? "—"}</Text>
              {estimate.schedule.length ? estimate.schedule.map((row) => (
                <View key={row.number} style={styles.scheduleRow}>
                  <Text style={styles.scheduleNumber}>{row.number}</Text>
                  <View style={styles.scheduleDetails}>
                    <Text style={styles.scheduleDate}>{row.date}</Text>
                    <Text style={styles.meta}>Principal {formatCurrency(row.principal)} · Interest {formatCurrency(row.interest)}</Text>
                  </View>
                  <Text style={styles.scheduleAmount}>{formatCurrency(row.instalment)}</Text>
                </View>
              )) : <Text style={styles.hint}>Schedule unavailable. Check the duration and first repayment date.</Text>}
              <Text style={[styles.hint, styles.scheduleNote]}>Fees are shown separately and deducted from disbursement. Penalties are not included in scheduled repayment.</Text>
            </View>
          </>
        ) : null}

        {savedId ? (
          <Text accessibilityLiveRegion="polite" style={styles.success}>
            {submitted
              ? `Application ${savedId} submitted for verification.`
              : `Draft ${savedId} saved on the server. You can continue editing and submit it from this review.`}
          </Text>
        ) : null}
        {errors.length > 0 ? (
          <View accessibilityRole="alert" style={styles.error}>
            {errors.map((message) => <Text key={message} style={styles.errorText}>{message}</Text>)}
          </View>
        ) : null}
        {busy ? <Text accessibilityLiveRegion="polite" style={styles.saving}>Saving application…</Text> : null}
        <View style={styles.footer}>
          <Pressable
            accessibilityRole="button"
            disabled={step === 0 || busy}
            onPress={previous}
            style={[styles.secondaryButton, (step === 0 || busy) && styles.disabled]}
          >
            <Text style={styles.secondaryButtonText}>Previous</Text>
          </Pressable>
          {submitted ? (
            <Pressable accessibilityRole="button" onPress={resetApplication} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Create another</Text>
            </Pressable>
          ) : step === steps.length - 1 ? (
            <View style={styles.footerActions}>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => void saveApplication("Draft")}
                style={[styles.secondaryButton, busy && styles.disabled]}
              >
                <Text style={styles.secondaryButtonText}>{busy ? "Saving…" : "Save as draft"}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={() => void saveApplication("Pending Verification")}
                style={[styles.primaryButton, busy && styles.disabled]}
              >
                {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryButtonText}>{draftId ? "Resubmit for verification" : "Submit application"}</Text>}
              </Pressable>
            </View>
          ) : (
            <Pressable accessibilityRole="button" onPress={next} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Next step  ›</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.page },
  content: pageContent,
  title: { color: colors.ink, fontSize: 26, fontWeight: "800", marginTop: 7 },
  subtitle: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 5, marginBottom: 14 },
  stepper: { flexDirection: "row", gap: 5, marginBottom: 16 },
  stepChip: { flex: 1, minHeight: 43, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: "#E6EBF5" },
  stepChipActive: { backgroundColor: colors.primary },
  stepChipComplete: { backgroundColor: colors.success },
  stepNumber: { color: colors.muted, fontSize: 14, fontWeight: "800" },
  stepNumberActive: { color: "white" },
  stepHeading: { marginBottom: 18 },
  stepCount: { color: colors.primary, fontSize: 11, fontWeight: "800", letterSpacing: 1.3 },
  stepTitle: { color: colors.ink, fontSize: 23, fontWeight: "800", marginTop: 5 },
  section: { ...panel, marginBottom: 14 },
  sectionHeading: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  sectionNumber: { color: colors.primaryDark, backgroundColor: colors.accent, borderRadius: 10, overflow: "hidden", paddingVertical: 6, paddingHorizontal: 8, fontSize: 13, fontWeight: "800" },
  sectionHeadingCopy: { flex: 1 },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: "800" },
  sectionDescription: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  formGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  fieldWrap: { flexGrow: 1, flexBasis: "46%", minWidth: 135, marginBottom: 3 },
  fullWidth: { width: "100%", flexBasis: "100%" },
  label: { color: colors.ink, fontSize: 13, fontWeight: "700", marginBottom: 7 },
  focused: { borderColor: colors.primary, backgroundColor: colors.surface },
  input: { minHeight: 50, backgroundColor: colors.page, borderColor: colors.border, borderWidth: 1, borderRadius: 13, paddingHorizontal: 12, color: colors.ink, fontSize: 15 },
  readonly: { backgroundColor: colors.page, color: colors.muted },
  multiline: { minHeight: 76, paddingTop: 10, textAlignVertical: "top" },
  choiceButton: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  choiceText: { color: colors.ink, fontSize: 13, flex: 1 },
  placeholder: { color: colors.muted },
  choiceChevron: { color: colors.muted, fontSize: 18, marginLeft: 8 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(16,42,67,0.35)", justifyContent: "center", padding: 24 },
  modalCard: { maxHeight: "75%", backgroundColor: colors.surface, borderRadius: 18, padding: 16 },
  modalTitle: { color: colors.ink, fontSize: 17, fontWeight: "800", marginBottom: 8 },
  modalOption: { minHeight: 46, borderBottomWidth: 1, borderColor: colors.border, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  modalOptionText: { color: colors.ink, fontSize: 14, flex: 1 },
  modalCheck: { color: colors.primary, fontWeight: "900" },
  modalClose: { alignItems: "center", padding: 12, marginTop: 5 },
  modalCloseText: { color: colors.primary, fontSize: 13, fontWeight: "800" },
  primaryButton: { backgroundColor: colors.primary, borderRadius: 12, paddingHorizontal: 15, minHeight: 48, alignItems: "center", justifyContent: "center" },
  primaryButtonText: { color: "#FFFFFF", fontSize: 14, textAlign: "center", fontWeight: "800" },
  secondaryButton: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: 12, paddingHorizontal: 13, minHeight: 48, alignItems: "center", justifyContent: "center" },
  secondaryButtonText: { color: colors.primaryDark, fontSize: 13, textAlign: "center", fontWeight: "800" },
  searchButton: { width: "100%", marginBottom: 3 },
  memberOption: { width: "100%", flexBasis: "100%", backgroundColor: colors.page, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12 },
  memberName: { color: colors.ink, fontSize: 13, fontWeight: "800" },
  meta: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 3 },
  loading: { marginVertical: 12 },
  pagination: { flexDirection: "row", flexWrap: "wrap", gap: 10, justifyContent: "space-between", alignItems: "center", marginTop: 4 },
  paginationButtons: { flexDirection: "row", gap: 7 },
  disabled: { opacity: 0.5 },
  memberProfile: { flexDirection: "row", gap: 12, backgroundColor: colors.accent, borderRadius: 14, padding: 12, marginTop: 5 },
  profileAvatar: { width: 62, height: 62, borderRadius: 31, overflow: "hidden", backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  profileImage: { width: "100%", height: "100%" },
  avatarText: { color: colors.primaryDark, fontSize: 20, fontWeight: "800" },
  profileInfo: { flex: 1 },
  profileEyebrow: { color: colors.primaryDark, fontSize: 9, letterSpacing: 1, fontWeight: "800" },
  profileName: { color: colors.ink, fontSize: 16, fontWeight: "800", marginVertical: 5 },
  linkText: { color: colors.primaryDark, fontSize: 11, fontWeight: "800", marginTop: 7 },
  hint: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 4 },
  estimateCard: { backgroundColor: colors.accent, borderRadius: 13, padding: 12, gap: 5 },
  estimateHeading: { flexDirection: "row", flexWrap: "wrap", gap: 5, alignItems: "center", justifyContent: "space-between" },
  estimateTitle: { color: colors.primaryDark, fontSize: 13, fontWeight: "800" },
  estimateBadge: { color: colors.primaryDark, fontSize: 9, fontWeight: "800", backgroundColor: colors.surface, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10 },
  estimateCount: { color: colors.ink, fontSize: 24, fontWeight: "800", marginTop: 4 },
  summaryList: { width: "100%", gap: 3 },
  summaryRow: { width: "100%", minHeight: 25, flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12, paddingVertical: 5, borderBottomWidth: 1, borderColor: colors.border },
  summaryLabel: { color: colors.muted, fontSize: 11, lineHeight: 16, flex: 1, flexShrink: 1 },
  summaryValue: { color: colors.ink, fontSize: 11, lineHeight: 16, fontWeight: "700", textAlign: "right", flex: 1, flexShrink: 1 },
  stepLayout: { gap: 0 },
  estimatePanel: { backgroundColor: colors.midnight, borderRadius: 16, padding: 15, marginBottom: 13 },
  panelEyebrow: { color: "#FFE19E", fontSize: 9, letterSpacing: 1.2, fontWeight: "800" },
  estimateCaption: { color: "#FFFFFF", fontSize: 12, marginTop: 12 },
  panelAmount: { color: "#FFFFFF", fontSize: 21, fontWeight: "800", marginVertical: 4 },
  panelUnit: { color: "#C3D0DD", fontSize: 12, fontWeight: "600" },
  notePanel: { backgroundColor: colors.warningBg, borderRadius: 16, padding: 15, marginBottom: 13 },
  fileButton: { borderWidth: 1, borderStyle: "dashed", borderColor: colors.primary, borderRadius: 12, padding: 12, backgroundColor: colors.accent },
  fileText: { color: colors.primaryDark, fontSize: 12, marginTop: 4 },
  fileRow: { flexDirection: "row", alignItems: "center", gap: 9, borderBottomWidth: 1, borderColor: colors.border, paddingVertical: 8 },
  fileInfo: { flex: 1 },
  fileName: { color: colors.ink, fontSize: 12, fontWeight: "700" },
  removeFile: { padding: 7 },
  removeFileText: { color: colors.danger, fontSize: 10, fontWeight: "800" },
  documentsIntro: { backgroundColor: colors.accent, borderRadius: 12, padding: 12 },
  documentCount: { color: colors.primaryDark, fontSize: 14, fontWeight: "800" },
  memberDocument: { flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 1, borderColor: colors.border, paddingVertical: 8 },
  documentIcon: { width: 38, height: 38, borderRadius: 9, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  documentIconText: { color: colors.primaryDark, fontSize: 9, fontWeight: "900" },
  documentThumbnail: { width: 54, height: 54, borderRadius: 8, backgroundColor: colors.page },
  documentLoader: { alignSelf: "flex-start", marginTop: 5 },
  reviewHero: { backgroundColor: colors.midnight, borderRadius: 18, padding: 17, marginBottom: 12 },
  reviewName: { color: "#FFFFFF", fontSize: 22, fontWeight: "800", marginTop: 8 },
  reviewMeta: { color: "#C3D0DD", fontSize: 11, marginTop: 5 },
  reviewAmount: { borderTopWidth: 1, borderColor: "rgba(255,255,255,0.18)", marginTop: 14, paddingTop: 12 },
  summaryHighlights: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 12 },
  highlight: { width: "48%", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 11 },
  highlightValue: { color: colors.ink, fontSize: 13, fontWeight: "800", marginTop: 5 },
  scheduleRow: { flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: 1, borderColor: colors.border, paddingVertical: 9 },
  scheduleNumber: { color: colors.primary, fontSize: 11, width: 25, fontWeight: "800" },
  scheduleDetails: { flex: 1 },
  scheduleDate: { color: colors.ink, fontSize: 11, fontWeight: "700" },
  scheduleAmount: { color: colors.ink, fontSize: 11, fontWeight: "800" },
  scheduleNote: { marginTop: 8 },
  error: { color: colors.danger, backgroundColor: colors.dangerBg, borderRadius: 12, padding: 11, marginVertical: 8, lineHeight: 18 },
  errorText: { color: colors.danger, fontSize: 12, lineHeight: 18 },
  success: { color: colors.success, backgroundColor: colors.successBg, borderRadius: 12, padding: 12, marginVertical: 10, fontSize: 12, lineHeight: 18 },
  saving: { color: colors.primaryDark, fontSize: 12, marginVertical: 8 },
  footer: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 5 },
  footerActions: { flexGrow: 1, flexBasis: "100%", justifyContent: "flex-end", gap: 8 },
});
