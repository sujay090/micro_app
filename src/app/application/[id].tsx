import { useCallback, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import {
  BadgeCheck,
  Camera,
  CheckCircle2,
  Clock3,
  FileImage,
  FileText,
  ImagePlus,
  MapPin,
  ShieldCheck,
  Upload,
  UserRound,
  WalletCards,
  type LucideIcon,
} from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ActionButton } from "../../components/ActionButton";
import { ApiError, loanAgentApi } from "../../api/client";
import type { DisbursementProof, PersonalLoanApplication } from "../../api/types";
import { useAuth } from "../../providers/AuthProvider";
import { PageHeader, StatusBadge } from "../../components/Workspace";
import { currency, formatDate } from "../../format";
import { colors, pageContent, panel } from "../../theme";

const MAX_PROOF_BYTES = 10 * 1024 * 1024;
const allowedContentTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function DetailRow({ label, value }: { label: string; value?: string | number | null }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value || "—"}</Text>
    </View>
  );
}

function Section({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeading}>
        <View style={styles.sectionIcon}><Icon size={17} color={colors.primary} strokeWidth={2.1} /></View>
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      <View style={styles.sectionContent}>{children}</View>
    </View>
  );
}

export default function ApplicationDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, expireSession } = useAuth();
  const [application, setApplication] = useState<PersonalLoanApplication | null>(null);
  const [proof, setProof] = useState<DisbursementProof | null>(null);
  const [selectedProof, setSelectedProof] = useState<{
    applicationId: string;
    asset: ImagePicker.ImagePickerAsset;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canUpload = user?.role === "admin" ||
    Boolean(user?.permissions.includes("personal_loans.disbursement_proof.upload"));
  const canReadProof = user?.role === "admin" ||
    Boolean(user?.permissions.includes("personal_loans.disbursement_proof.read"));
  const image = selectedProof?.applicationId === id ? selectedProof.asset : null;

  const loadApplication = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const response = await loanAgentApi.getApplication(id);
      setApplication(response.application);
      if (response.application.disbursementProofStatus === "Uploaded" && canReadProof) {
        const proofResponse = await loanAgentApi.getProof(id);
        setProof(proofResponse.proof);
      } else {
        setProof(null);
      }
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        expireSession();
        router.replace("/");
      } else {
        setError(reason instanceof Error ? reason.message : "Could not load this application.");
      }
    } finally {
      setLoading(false);
    }
  }, [id, expireSession, canReadProof]);

  useFocusEffect(useCallback(() => {
    if (!user) {
      router.replace("/");
      return;
    }
    void loadApplication();
  }, [user, loadApplication]));

  const selectImage = async (useCamera: boolean) => {
    setError(null);
    try {
      if (useCamera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setError("Camera access is needed to photograph the loan delivery.");
          return;
        }
      } else {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          setError("Photo access is needed to select the loan delivery image.");
          return;
        }
      }

      const result = useCamera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.75 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.75 });
      if (result.canceled || !result.assets[0]) return;

      const asset = result.assets[0];
      const extension = asset.uri.split(".").pop()?.toLowerCase();
      const contentType = asset.mimeType?.toLowerCase() ?? (
        extension === "png" ? "image/png"
          : extension === "webp" ? "image/webp"
            : extension === "jpg" || extension === "jpeg" ? "image/jpeg"
              : ""
      );
      if (!allowedContentTypes.has(contentType)) {
        setError("Choose a JPEG, PNG, or WebP image.");
        return;
      }
      if (typeof asset.fileSize === "number" && asset.fileSize > MAX_PROOF_BYTES) {
        setError("Choose an image smaller than 10 MB.");
        return;
      }
      setSelectedProof({ applicationId: id ?? "", asset });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not open the image picker.");
    }
  };

  const chooseImageSource = () => {
    Alert.alert("Add delivery proof", "Take a new photo or select an existing image.", [
      { text: "Take photo", onPress: () => void selectImage(true) },
      { text: "Choose from gallery", onPress: () => void selectImage(false) },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const uploadImage = async () => {
    if (!id || !image || !canUpload) return;
    setUploading(true);
    setError(null);
    try {
      const contentType = image.mimeType?.toLowerCase();
      if (
        !contentType ||
        !allowedContentTypes.has(contentType) ||
        (typeof image.fileSize === "number" &&
          (image.fileSize <= 0 || image.fileSize > MAX_PROOF_BYTES))
      ) {
        throw new Error("Choose a JPEG, PNG, or WebP image smaller than 10 MB.");
      }
      const extension = contentType === "image/png" ? "png" : contentType === "image/webp" ? "webp" : "jpg";
      await loanAgentApi.uploadProof(id, {
        uri: image.uri,
        name: `loan-proof-${Date.now()}.${extension}`,
        contentType,
      });
      setSelectedProof(null);
      await loadApplication();
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        expireSession();
        router.replace("/");
      } else {
        setError(reason instanceof Error ? reason.message : "Proof upload failed. Please try again.");
      }
    } finally {
      setUploading(false);
    }
  };

  if (loading && !application) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centered}><ActivityIndicator size="large" color={colors.primary} /></View>
      </SafeAreaView>
    );
  }

  if (!application) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.page}>
          <PageHeader title="Loan application" back="Applications" />
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          <ActionButton label="Try again" onPress={() => void loadApplication()} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <PageHeader title="Loan application" back="Applications" />

        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.applicationId}>
              <FileText size={13} color="#FFE19E" />
              <Text style={styles.eyebrow}>{application.id}</Text>
            </View>
            <StatusBadge status={application.status} />
          </View>
          <Text style={styles.name}>{application.applicantName}</Text>
          <View style={styles.memberLineWrap}>
            <UserRound size={14} color="#DCE6FF" />
            <Text style={styles.memberLine}>{application.memberId}</Text>
            <View style={styles.heroDot} />
            <MapPin size={13} color="#DCE6FF" />
            <Text style={styles.memberLine} numberOfLines={1}>{application.branch}</Text>
          </View>
          <View style={styles.loanAmount}>
            <View style={styles.amountHeading}>
              <WalletCards size={15} color="#DCE6FF" />
              <Text style={styles.amountLabel}>REQUESTED LOAN</Text>
            </View>
            <Text style={styles.amount}>{currency(application.requestedAmount)}</Text>
          </View>
        </View>

        <Section title="Member details" icon={UserRound}>
          <DetailRow label="Mobile number" value={application.mobileNumber} />
          <DetailRow label="Address" value={application.member?.address} />
          <DetailRow label="KYC status" value={application.member?.kycStatus} />
        </Section>

        <Section title="Loan details" icon={WalletCards}>
          <DetailRow label="Product" value={application.loan?.product} />
          <DetailRow label="Purpose" value={application.purpose} />
          <DetailRow label="Tenure" value={application.loan ? `${application.loan.duration} ${application.loan.durationUnit}` : "—"} />
          <DetailRow label="Repayment" value={application.repayment?.frequency} />
          <DetailRow label="First instalment" value={formatDate(application.repayment?.firstRepaymentDate)} />
          <DetailRow label="Application date" value={formatDate(application.applicationDate)} />
        </Section>

        <Section title="Review history" icon={BadgeCheck}>
          <DetailRow label="Application decision" value={application.applicationDecision} />
          <DetailRow label="Reviewed by" value={application.applicationDecisionByName} />
          <DetailRow label="Decision date" value={formatDate(application.applicationDecisionAt)} />
          <DetailRow label="Disbursement decision" value={application.disbursementDecision} />
          <DetailRow label="Disbursement reviewer" value={application.disbursementDecisionByName} />
          {application.activity?.map((activity, index) => (
            <View key={`${activity.date}-${index}`} style={styles.activity}>
              <View style={styles.activityDot} />
              <View style={styles.activityText}>
                <Text style={styles.activityTitle}>{activity.action}</Text>
                <Text style={styles.activityMeta}>{activity.actor} · {formatDate(activity.date)}</Text>
                {activity.note ? <Text style={styles.activityNote}>{activity.note}</Text> : null}
              </View>
            </View>
          ))}
        </Section>

        <Section title="Disbursement proof" icon={FileImage}>
          <View style={styles.proofIntro}>
            <View style={styles.proofIntroIcon}><ShieldCheck size={19} color={colors.primary} /></View>
            <Text style={styles.proofDescription}>
              Capture or select a photo confirming this loan was delivered to the member.
            </Text>
          </View>
          {proof?.downloadUrl ? (
            <View style={styles.proofPreview}>
              <Image source={{ uri: proof.downloadUrl }} style={imageStyles.previewImage} resizeMode="cover" />
              <View style={styles.proofMetaRow}>
                <CheckCircle2 size={14} color={colors.success} />
                <Text style={styles.proofMeta}>
                  Uploaded by {proof.uploadedByName} · {formatDate(proof.uploadedAt)}
                </Text>
              </View>
            </View>
          ) : (
            <View style={styles.proofStatus}>
              <View style={styles.proofStatusIcon}><Clock3 size={15} color={colors.warning} /></View>
              <View style={styles.proofStatusCopy}>
                <Text style={styles.proofStatusLabel}>Proof status</Text>
                <Text style={styles.proofStatusValue}>
                  {application.disbursementProofStatus ?? "Not uploaded"}
                </Text>
              </View>
            </View>
          )}
          {application.status === "Pending Disbursement" && canUpload ? (
            <>
              {image ? (
                <View style={styles.selectedImageWrap}>
                  <Image source={{ uri: image.uri }} style={imageStyles.previewImage} resizeMode="cover" />
                  <Text style={styles.proofMeta}>
                    {typeof image.fileSize === "number"
                      ? `Photo selected · ${(image.fileSize / (1024 * 1024)).toFixed(1)} MB`
                      : "Photo selected"}
                  </Text>
                </View>
              ) : null}
              <View style={styles.actionGroup}>
                <ActionButton
                  label={image ? "Choose another photo" : "Take or choose a photo"}
                  variant="secondary"
                  icon={image ? ImagePlus : Camera}
                  disabled={uploading}
                  onPress={chooseImageSource}
                />
                {image ? (
                  <ActionButton
                    label="Upload delivery proof"
                    icon={Upload}
                    busy={uploading}
                    onPress={() => void uploadImage()}
                  />
                ) : null}
              </View>
            </>
          ) : null}
          {application.status === "Pending Disbursement" && !canUpload ? (
            <Text style={styles.permissionNotice}>
              Your employee account needs disbursement-proof upload permission.
            </Text>
          ) : null}
          {application.status !== "Pending Disbursement" ? (
            <Text style={styles.permissionNotice}>
              Proof uploads are available when an application is pending disbursement.
            </Text>
          ) : null}
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.page },
  centered: { flex: 1, alignItems: "center", justifyContent: "center" },
  page: pageContent,
  hero: { backgroundColor: colors.midnight, borderRadius: 22, padding: 18, marginBottom: 16 },
  heroTop: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  applicationId: { flexDirection: "row", alignItems: "center", gap: 6 },
  eyebrow: { color: "#FFE19E", fontSize: 12, letterSpacing: 1, fontWeight: "800" },
  name: { color: "#FFFFFF", fontSize: 25, fontWeight: "800", marginTop: 16, letterSpacing: -0.5 },
  memberLineWrap: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 },
  memberLine: { color: "#DCE6FF", fontSize: 13, flexShrink: 1 },
  heroDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: "#8299AE", marginHorizontal: 2 },
  loanAmount: { borderTopWidth: 1, borderColor: "rgba(255,255,255,0.16)", marginTop: 18, paddingTop: 15 },
  amountHeading: { flexDirection: "row", alignItems: "center", gap: 7 },
  amountLabel: { color: "#DCE6FF", fontSize: 11, letterSpacing: 1.2, fontWeight: "800" },
  amount: { color: "#FFFFFF", fontSize: 29, fontWeight: "900", marginTop: 4 },
  section: { ...panel, marginBottom: 14 },
  sectionHeading: { flexDirection: "row", alignItems: "center", gap: 9, marginBottom: 14 },
  sectionIcon: { width: 32, height: 32, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: "colors.accent" },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: "800" },
  sectionContent: { gap: 11 },
  detailRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 18, paddingVertical: 2 },
  detailLabel: { color: colors.muted, fontSize: 13, flex: 1 },
  detailValue: { color: colors.ink, fontSize: 13, lineHeight: 19, fontWeight: "700", flex: 1, textAlign: "right" },
  activity: { borderTopWidth: 1, borderColor: "colors.border", paddingTop: 12, flexDirection: "row", gap: 9 },
  activityDot: { width: 8, height: 8, borderRadius: 4, marginTop: 4, backgroundColor: colors.primary },
  activityText: { flex: 1 },
  activityTitle: { color: colors.ink, fontSize: 13, fontWeight: "800" },
  activityMeta: { color: colors.muted, fontSize: 12, marginTop: 4 },
  activityNote: { color: colors.ink, fontSize: 13, lineHeight: 19, marginTop: 5 },
  proofIntro: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 13 },
  proofIntroIcon: { width: 38, height: 38, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: colors.accent },
  proofDescription: { flex: 1, color: colors.muted, fontSize: 13, lineHeight: 19 },
  proofStatus: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 13, backgroundColor: "#FAF7EF", marginBottom: 13 },
  proofStatusIcon: { width: 32, height: 32, alignItems: "center", justifyContent: "center", borderRadius: 11, backgroundColor: "#FFF0CB" },
  proofStatusCopy: { flex: 1, gap: 3 },
  proofStatusLabel: { color: colors.muted, fontSize: 12 },
  proofStatusValue: { color: colors.ink, fontSize: 13, fontWeight: "800" },
  proofPreview: { marginBottom: 14 },
  selectedImageWrap: { marginBottom: 12 },
  proofMetaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 },
  proofMeta: { color: colors.muted, fontSize: 12, flexShrink: 1 },
  actionGroup: { gap: 9, marginTop: 3 },
  permissionNotice: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 10, padding: 11, borderRadius: 12, backgroundColor: colors.page },
  error: { color: colors.danger, backgroundColor: colors.dangerBg, borderRadius: 12, padding: 12, marginVertical: 10, lineHeight: 20 },
});

const imageStyles = StyleSheet.create({
  previewImage: { width: "100%", height: 220, borderRadius: 15, backgroundColor: colors.page },
});
