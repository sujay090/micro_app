import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { router } from "expo-router";
import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { CalendarDays } from "lucide-react-native";
import {
  createInitialForm,
  localDate,
  registrationErrorField,
  validateRegistration,
  type FieldErrors,
  type FieldKey,
  type FileField,
  type RegistrationForm,
} from "../../memberRegistration";
import { MemberUploadError, uploadMemberFiles, type SelectedFile, type UploadProgress } from "../../memberUploads";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { SafeAreaView } from "react-native-safe-area-context";
import { agentMemberApi } from "../../api/client";
import type {
  MemberBranch,
  MemberRegistrationAgent,
  MemberRegistrationPayload,
} from "../../api/types";
import { ActionButton } from "../../components/ActionButton";
import { useAuth } from "../../providers/AuthProvider";
import { PageHeader } from "../../components/Workspace";
import { colors, pageContent, panel } from "../../theme";

type Choice = { label: string; value: string };

const genderOptions: Choice[] = [
  { label: "Female", value: "female" },
  { label: "Male", value: "male" },
  { label: "Other", value: "other" },
  { label: "Prefer not to say", value: "prefer_not_to_say" },
];

const maritalOptions: Choice[] = [
  { label: "Not specified", value: "" },
  { label: "Single", value: "single" },
  { label: "Married", value: "married" },
  { label: "Widowed", value: "widowed" },
  { label: "Divorced", value: "divorced" },
  { label: "Separated", value: "separated" },
];

function optionalValue(value: string): string | null {
  return value.trim() || null;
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
      <View style={styles.sectionFields}>{children}</View>
    </View>
  );
}

type Control = React.ComponentRef<typeof TextInput> | React.ComponentRef<typeof View>;
type FieldFeedback = {
  error?: string;
  controlRef?: (control: Control | null) => void;
};

function FieldError({ message }: { message?: string }) {
  return message ? <Text style={styles.fieldError} accessibilityLiveRegion="polite">{message}</Text> : null;
}

function Field({
  error,
  controlRef,
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  secureTextEntry = false,
  showPasswordToggle = false,
  multiline = false,
  maxLength,
  editable = true,
  autoCapitalize,
}: FieldFeedback & {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  keyboardType?: TextInputProps["keyboardType"];
  secureTextEntry?: boolean;
  showPasswordToggle?: boolean;
  multiline?: boolean;
  maxLength?: number;
  editable?: boolean;
  autoCapitalize?: TextInputProps["autoCapitalize"];
}) {
  const [passwordVisible, setPasswordVisible] = useState(false);

  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={showPasswordToggle ? styles.passwordInputWrap : undefined}>
        <TextInput
          ref={controlRef}
          accessibilityLabel={label}
          accessibilityHint={error}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[
            styles.input, focused && styles.focused,
            showPasswordToggle && styles.passwordInput,
            multiline && styles.multiline,
            !!error && styles.invalid,
          ]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          keyboardType={keyboardType}
          secureTextEntry={secureTextEntry && !passwordVisible}
          editable={editable}
          autoCapitalize={autoCapitalize}
          multiline={multiline}
          textAlignVertical={multiline ? "top" : "center"}
          maxLength={maxLength}
        />
        {showPasswordToggle ? (
          <Pressable
            style={styles.passwordToggle}
            accessibilityRole="button"
            accessibilityLabel={passwordVisible ? "Hide password" : "Show password"}
            accessibilityState={{ selected: passwordVisible }}
            onPress={() => setPasswordVisible((visible) => !visible)}
          >
            <Text style={styles.passwordToggleText}>{passwordVisible ? "Hide" : "Show"}</Text>
          </Pressable>
        ) : null}
      </View>
      <FieldError message={error} />
    </View>
  );
}

function ChoiceField({
  error,
  controlRef,
  label,
  value,
  options,
  placeholder,
  onChange,
  disabled = false,
}: FieldFeedback & {
  label: string;
  value: string;
  options: Choice[];
  placeholder: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const selectedLabel = options.find((option) => option.value === value)?.label;

  return (
    <>
      <View style={styles.fieldWrap}>
        <Text style={styles.label}>{label}</Text>
        <Pressable
          ref={controlRef}
          accessibilityHint={error}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${selectedLabel ?? placeholder}`}
          disabled={disabled}
          onPress={() => setVisible(true)}
          style={[styles.input, styles.choiceButton, disabled && styles.disabled, !!error && styles.invalid]}
        >
          <Text style={[styles.choiceText, !selectedLabel && styles.placeholder]}>
            {selectedLabel ?? placeholder}
          </Text>
          <Text style={styles.choiceChevron}>⌄</Text>
        </Pressable>
        <FieldError message={error} />
      </View>
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={() => setVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>{label}</Text>
            <FlatList
              data={options}
              keyExtractor={(option) => option.value || "empty"}
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    onChange(item.value);
                    setVisible(false);
                  }}
                  style={styles.modalOption}
                >
                  <Text style={styles.modalOptionText}>{item.label}</Text>
                  {value === item.value ? <Text style={styles.modalCheck}>✓</Text> : null}
                </Pressable>
              )}
            />
            <Pressable accessibilityRole="button" onPress={() => setVisible(false)} style={styles.modalClose}>
              <Text style={styles.modalCloseText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

export default function RegisterMemberScreen() {
  const { user } = useAuth();
  const canReadBranches = Boolean(user?.permissions.includes("branches.read"));
  const canUploadFiles = Boolean(user?.permissions.includes("member_files.upload"));
  const currentUserId = user?.id ?? "";
  const [form, setForm] = useState(() => createInitialForm(user?.id ?? ""));
  const [branches, setBranches] = useState<MemberBranch[]>([]);
  const [agents, setAgents] = useState<MemberRegistrationAgent[]>([]);
  const [branchError, setBranchError] = useState<string | null>(null);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [branchesLoading, setBranchesLoading] = useState(canReadBranches);
  const [agentsLoading, setAgentsLoading] = useState(true);
  const [files, setFiles] = useState<Partial<Record<FileField, SelectedFile>>>({});
  const [progress, setProgress] = useState<UploadProgress | null>(null);
  const [busy, setBusy] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const controls = useRef<Partial<Record<FieldKey, Control | null>>>({});
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [createdMemberNumber, setCreatedMemberNumber] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void agentMemberApi.registrationAgents()
      .then(({ data }) => {
        if (!active) return;
        setAgents(data);
        if (data.length && !data.some((agent) => agent.id === currentUserId)) {
          setForm((current) => ({
            ...current,
            registeredByEmployeeId: data.some((agent) => agent.id === current.registeredByEmployeeId)
              ? current.registeredByEmployeeId
              : data[0].id,
          }));
        }
      })
      .catch((reason: unknown) => {
        if (active) setAgentError(reason instanceof Error ? reason.message : "Could not load employees.");
      })
      .finally(() => {
        if (active) setAgentsLoading(false);
      });

    if (canReadBranches) {
      void agentMemberApi.branches()
        .then(({ data }) => {
          if (!active) return;
          setBranches(data);
          const defaultBranch = data.find((branch) => branch.is_active && branch.is_default);
          if (defaultBranch) {
            setForm((current) => ({
              ...current,
              registrationBranch: current.registrationBranch || defaultBranch.id,
            }));
          }
        })
        .catch((reason: unknown) => {
          if (active) setBranchError(reason instanceof Error ? reason.message : "Could not load branches.");
        })
        .finally(() => {
          if (active) setBranchesLoading(false);
        });
    }
    return () => {
      active = false;
    };
  }, [canReadBranches, currentUserId]);

  const registerControl = useCallback((key: FieldKey, control: Control | null) => {
    controls.current[key] = control;
  }, []);

  const feedback = (key: FieldKey): FieldFeedback => ({
    error: errors[key],
    controlRef: (control) => registerControl(key, control),
  });

  const focusField = (key: FieldKey) => {
    // Measure after inline error labels have been laid out.
    requestAnimationFrame(() => {
      const control = controls.current[key];
      const content = scroll.current?.getInnerViewRef();
      if (!control || !content) return;
      if (!("isFocused" in control)) Keyboard.dismiss();
      control.focus();
      control.measureLayout(content, (_, y) => {
        scroll.current?.scrollTo({ y: Math.max(0, y - 54), animated: true });
      });
    });
  };

  const showFieldError = (key: FieldKey, message: string) => {
    setErrors((current) => ({ ...current, [key]: message }));
    focusField(key);
  };

  const clearFieldError = (key: FieldKey) => {
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const update = (key: keyof RegistrationForm, value: string) => {
    clearFieldError(key);
    if (key === "initialPassword" && value && value === form.confirmPassword) {
      clearFieldError("confirmPassword");
    }
    setForm((current) => ({ ...current, [key]: value }));
  };

  const textField = (key: keyof RegistrationForm) => ({
    ...feedback(key),
    value: form[key],
    onChangeText: (value: string) => update(key, value),
  });

  const openBirthCalendar = () => {
    Keyboard.dismiss();
    const today = new Date();
    DateTimePickerAndroid.open({
      mode: "date",
      display: "calendar",
      value: form.dateOfBirth ? new Date(form.dateOfBirth + "T00:00:00") : today,
      maximumDate: today,
      onValueChange: (_, date) => update("dateOfBirth", localDate(date)),
      onError: () => showFieldError("dateOfBirth", "Could not open the calendar. Please try again."),
    });
  };

  const setFile = (field: FileField, file: SelectedFile) => {
    clearFieldError(field);
    setFiles((current) => ({ ...current, [field]: file }));
  };

  const pickPhoto = async (useCamera: boolean) => {
    setError(null);
    try {
      if (useCamera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          showFieldError("photograph", "Camera access is needed to take the member photograph.");
          return;
        }
      } else {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          showFieldError("photograph", "Photo library access is needed to select the member photograph.");
          return;
        }
      }
      const result = useCamera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.8 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      const ext = asset.uri.split(".").pop()?.toLowerCase();
      const mimeType = asset.mimeType?.toLowerCase() ??
        (ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : ext === "jpg" || ext === "jpeg" ? "image/jpeg" : "");
      if (!["image/jpeg", "image/png", "image/webp"].includes(mimeType)) {
        showFieldError("photograph", "Choose a JPEG, PNG, or WebP photograph.");
        return;
      }
      setFile("photograph", {
        uri: asset.uri,
        name: asset.fileName ?? `member-photo.${mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg"}`,
        mimeType,
        size: asset.fileSize,
      });
    } catch (reason) {
      showFieldError("photograph", reason instanceof Error ? reason.message : "Could not open the photo picker.");
    }
  };

  const choosePhoto = () => {
    Alert.alert("Member photograph", "Take a new photo or select an existing image.", [
      { text: "Take photo", onPress: () => void pickPhoto(true) },
      { text: "Choose from gallery", onPress: () => void pickPhoto(false) },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const pickDocument = async (field: Exclude<FileField, "photograph">) => {
    setError(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["application/pdf", "image/jpeg", "image/png"],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      const ext = asset.name.split(".").pop()?.toLowerCase();
      const mimeType = asset.mimeType?.toLowerCase() ??
        (ext === "pdf" ? "application/pdf" : ext === "png" ? "image/png" : ext === "jpg" || ext === "jpeg" ? "image/jpeg" : "");
      if (!["application/pdf", "image/jpeg", "image/png"].includes(mimeType)) {
        showFieldError(field, "Choose a PDF, JPEG, or PNG document.");
        return;
      }
      setFile(field, {
        uri: asset.uri,
        name: asset.name,
        mimeType,
        size: asset.size,
      });
    } catch (reason) {
      showFieldError(field, reason instanceof Error ? reason.message : "Could not open the document picker.");
    }
  };

  const promptForFile = (field: FileField) => {
    if (!canUploadFiles) return;
    if (field === "photograph") choosePhoto();
    else void pickDocument(field);
  };

  const fileButton = (field: FileField, label: string) => (
    <Pressable
      ref={(node) => registerControl(field, node)}
      accessibilityRole="button"
      disabled={!canUploadFiles || busy}
      onPress={() => promptForFile(field)}
      style={[styles.fileButton, !canUploadFiles && styles.disabled, !!errors[field] && styles.invalid]}
    >
      <Text style={styles.fileTitle}>{label}</Text>
      <Text style={styles.fileName}>
        {files[field]?.name ?? (canUploadFiles ? "Tap to select (PDF/JPG/PNG)" : "Upload permission required")}
      </Text>
      <FieldError message={errors[field]} />
    </Pressable>
  );

  const resetForm = () => {
    const defaultBranch = branches.find((branch) => branch.is_active && branch.is_default);
    setForm(createInitialForm(user?.id ?? "", defaultBranch?.id ?? ""));
    setFiles({});
    setCreatedMemberNumber(null);
    setErrors({});
    setError(null);
  };

  const submit = async () => {
    if (busy) return;
    const problems = validateRegistration(form, agents);
    setErrors(problems);
    setError(null);
    const first = Object.keys(problems)[0] as FieldKey | undefined;
    if (first) {
      focusField(first);
      return;
    }
    if (Object.keys(files).length > 0 && !canUploadFiles) {
      setError("Your account needs member_files.upload permission to upload supporting files.");
      return;
    }

    setBusy(true);
    try {
      const uploaded = await uploadMemberFiles(files, setProgress);

      const aadhaar = form.aadhaarNumber.trim();
      const pan = form.panNumber.trim();
      const payload: MemberRegistrationPayload = {
        first_name: form.firstName.trim(),
        last_name: form.lastName.trim(),
        father_or_husband_name: form.guardianName.trim(),
        date_of_birth: form.dateOfBirth,
        gender: form.gender as MemberRegistrationPayload["gender"],
        mobile_number: form.mobileNumber.trim(),
        marital_status: optionalValue(form.maritalStatus),
        alternate_mobile_number: optionalValue(form.alternateMobile),
        email: form.email.trim().toLowerCase(),
        initial_password: form.initialPassword,
        registered_by_employee_id: form.registeredByEmployeeId || null,
        present_address: optionalValue(form.presentAddress),
        ...(form.registrationBranch ? { branch_id: form.registrationBranch } : {}),
        ...(uploaded.photograph ? { photograph_reference: uploaded.photograph } : {}),
        ...(uploaded.idProof ? { id_proof_reference: uploaded.idProof } : {}),
        identity_proof_type: aadhaar ? "aadhaar" : pan ? "pan" : null,
        ...(aadhaar ? { identity_proof_number: aadhaar } : {}),
        ...(pan ? { pan } : {}),
        kyc_document_references: [
          uploaded.panCard,
          uploaded.aadhaarCard,
        ].filter((key): key is string => Boolean(key)),
      };
      const { member } = await agentMemberApi.create(payload);
      if (user?.permissions.includes("members.read")) {
        router.replace({ pathname: "/member/[id]", params: { id: member.id } });
      } else {
        setCreatedMemberNumber(member.member_number);
      }
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Could not register this member.";
      const field = reason instanceof MemberUploadError ? reason.field : registrationErrorField(message);
      if (field && controls.current[field]) showFieldError(field, message);
      else setError(message);
    } finally {
      setProgress(null);
      setBusy(false);
    }
  };

  if (!user?.permissions.includes("members.create")) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.content}>
          <Text style={styles.title}>Permission required</Text>
          <Text style={styles.subtitle}>Your account needs members.create permission to register a member.</Text>
          <ActionButton label="Back" variant="secondary" onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }

  const activeBranches = branches.filter((branch) => branch.is_active);
  const branchChoices = activeBranches.map((branch) => ({
    label: `${branch.name}${branch.is_default ? " (default)" : ""}`,
    value: branch.id,
  }));
  const agentChoices = agents.map((agent) => ({
    label: `${agent.first_name} ${agent.last_name} · ${agent.employee_number}`,
    value: agent.id,
  }));

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView ref={scroll} removeClippedSubviews={false} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <PageHeader title="Register member" />
        <Section number="00" title="Registration details">
          <Field label="Member ID" value="Assigned after saving" onChangeText={() => {}} editable={false} />
          {branchesLoading ? (
            <ActivityIndicator color={colors.primary} style={styles.loading} />
          ) : branchChoices.length ? (
            <ChoiceField
              label="Branch"
              {...feedback("registrationBranch")}
              value={form.registrationBranch}
              options={branchChoices}
              placeholder="Select branch"
              onChange={(value) => update("registrationBranch", value)}
            />
          ) : (
            <Text style={styles.hint}>
              {branchError ?? "The server will assign the default active branch."}
            </Text>
          )}
          {branchError && branchChoices.length ? <Text style={styles.hint}>{branchError}</Text> : null}
          {agentsLoading ? (
            <ActivityIndicator color={colors.primary} style={styles.loading} />
          ) : agentChoices.length ? (
            <ChoiceField
              label="Employee / Agent *"
              {...feedback("registeredByEmployeeId")}
              value={form.registeredByEmployeeId}
              options={agentChoices}
              placeholder="Select employee"
              onChange={(value) => update("registeredByEmployeeId", value)}
            />
          ) : (
            <Text style={styles.hint}>
              {agentError ?? "The signed-in agent will be recorded as the registrant."}
            </Text>
          )}
          {agentError && agentChoices.length ? <Text style={styles.hint}>{agentError}</Text> : null}
        </Section>

        <Section number="01" title="Personal information">
          <Field label="First name *" {...textField("firstName")} />
          <Field label="Last name *" {...textField("lastName")} />
          <Field label="Father / husband name *" {...textField("guardianName")} />
          {Platform.OS === "android" ? (
            <View style={styles.fieldWrap}>
              <Text style={styles.label}>Date of birth *</Text>
              <Pressable
                ref={(node) => registerControl("dateOfBirth", node)}
                accessibilityRole="button"
                accessibilityLabel={`Date of birth: ${form.dateOfBirth || "Select date"}`}
                accessibilityHint={errors.dateOfBirth || "Opens the calendar"}
                onPress={openBirthCalendar}
                style={[styles.input, styles.choiceButton, !!errors.dateOfBirth && styles.invalid]}
              >
                <Text style={[styles.choiceText, !form.dateOfBirth && styles.placeholder]}>
                  {form.dateOfBirth ? form.dateOfBirth.split("-").reverse().join("/") : "Select date of birth"}
                </Text>
                <CalendarDays size={20} color={errors.dateOfBirth ? colors.danger : colors.primary} />
              </Pressable>
              <FieldError message={errors.dateOfBirth} />
            </View>
          ) : (
            <Field label="Date of birth *" {...textField("dateOfBirth")} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" />
          )}
          <ChoiceField
            label="Gender *"
            {...feedback("gender")}
            value={form.gender}
            options={genderOptions}
            placeholder="Select gender"
            onChange={(value) => update("gender", value)}
          />
          <ChoiceField
            label="Marital status"
            {...feedback("maritalStatus")}
            value={form.maritalStatus}
            options={maritalOptions}
            placeholder="Select marital status"
            onChange={(value) => update("maritalStatus", value)}
          />
          <Field label="Mobile number *" {...textField("mobileNumber")} keyboardType="phone-pad" />
          <Field label="Alternate mobile number" {...textField("alternateMobile")} keyboardType="phone-pad" />
          <Field label="Email address *" {...textField("email")} keyboardType="email-address" autoCapitalize="none" />
          <Field label="Address" {...textField("presentAddress")} multiline />
        </Section>

        <Section
          number="02"
          title="Member documents"
          description="Aadhaar, PAN, a photo and supporting files are optional."
        >
          <Field
            label="Aadhaar number"
            {...textField("aadhaarNumber")}
            onChangeText={(value) => update("aadhaarNumber", value.replace(/\D/g, "").slice(0, 12))}
            keyboardType="number-pad"
            maxLength={12}
          />
          <Field
            label="PAN number"
            {...textField("panNumber")}
            onChangeText={(value) => update("panNumber", value.toUpperCase())}
            autoCapitalize="characters"
          />
          {fileButton("panCard", "PAN Card")}
          {fileButton("aadhaarCard", "Aadhaar Card")}
          {fileButton("photograph", "Passport Photo")}
          {fileButton("idProof", "ID Proof")}
          {!canUploadFiles ? (
            <Text style={styles.hint}>Your employee account needs member_files.upload permission to attach supporting files.</Text>
          ) : null}
        </Section>

        <Section
          number="03"
          title="Member account access"
          description="Set the initial password and hand it to the member securely. Do not send the password by email."
        >
          <Field
            label="Initial password *"
            {...textField("initialPassword")}
            placeholder="4 to 8 characters"
            secureTextEntry
            showPasswordToggle
            maxLength={8}
            autoCapitalize="none"
          />
          <Field
            label="Confirm password *"
            {...textField("confirmPassword")}
            placeholder="Re-enter initial password"
            secureTextEntry
            showPasswordToggle
            maxLength={8}
            autoCapitalize="none"
          />
        </Section>

        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {createdMemberNumber ? (
          <Text style={styles.success}>
            Member {createdMemberNumber} registered. Your account does not have permission to view member profiles.
          </Text>
        ) : null}
        {progress !== null && (
          <View style={styles.uploadPanel} accessibilityLiveRegion="polite">
            <Text style={styles.uploadLabel}>
              {progress === "preparing" ? "Preparing files…" : progress === 100
                ? "100% uploaded · Saving member…" : `Uploading files… ${progress}%`}
            </Text>
            {typeof progress === "number" && (
              <View style={styles.uploadTrack} accessibilityRole="progressbar" accessibilityLabel="File upload"
                accessibilityValue={{ min: 0, max: 100, now: progress }}>
                <View style={[styles.uploadFill, { width: `${progress}%` }]} />
              </View>
            )}
          </View>
        )}
        <View style={styles.actions}>
          <ActionButton
            label={createdMemberNumber ? "Register another member" : "Reset form"}
            variant="secondary"
            disabled={busy}
            onPress={resetForm}
          />
          {!createdMemberNumber ? (
            <ActionButton label="Save member" busy={busy} onPress={() => void submit()} />
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.page },
  uploadPanel: { gap: 8, paddingHorizontal: 4 },
  uploadLabel: { color: colors.primaryDark, fontSize: 14, fontWeight: "600", fontVariant: ["tabular-nums"] },
  uploadTrack: { height: 7, borderRadius: 4, backgroundColor: colors.border, overflow: "hidden" },
  uploadFill: { height: "100%", backgroundColor: colors.primary, borderRadius: 4 },
  content: pageContent,
  title: { color: colors.ink, fontSize: 26, fontWeight: "800", marginTop: 7 },
  subtitle: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 5 },
  section: { ...panel, marginBottom: 14 },
  sectionHeading: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 12 },
  sectionNumber: { color: colors.primaryDark, backgroundColor: colors.accent, borderRadius: 10, overflow: "hidden", paddingVertical: 6, paddingHorizontal: 8, fontSize: 13, fontWeight: "800" },
  sectionHeadingCopy: { flex: 1 },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: "800" },
  sectionDescription: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  sectionFields: { gap: 6 },
  fieldWrap: { marginTop: 7 },
  label: { color: colors.ink, fontSize: 13, fontWeight: "700", marginBottom: 7 },
  invalid: { borderColor: colors.danger, borderWidth: 1.5, backgroundColor: colors.dangerBg },
  fieldError: { color: colors.danger, fontSize: 13, lineHeight: 18, marginTop: 5 },
  focused: { borderColor: colors.primary, backgroundColor: colors.surface },
  input: { minHeight: 50, backgroundColor: colors.page, borderColor: colors.border, borderWidth: 1, borderRadius: 13, paddingHorizontal: 12, color: colors.ink, fontSize: 15 },
  passwordInputWrap: { position: "relative", justifyContent: "center" },
  passwordInput: { paddingRight: 64 },
  passwordToggle: { position: "absolute", right: 10, paddingVertical: 8, paddingHorizontal: 2 },
  passwordToggleText: { color: colors.primary, fontSize: 11, fontWeight: "800" },
  multiline: { minHeight: 78, paddingTop: 11 },
  choiceButton: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  choiceText: { color: colors.ink, fontSize: 14, flex: 1 },
  placeholder: { color: colors.muted },
  choiceChevron: { color: colors.muted, fontSize: 18 },
  disabled: { opacity: 0.6 },
  hint: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 8 },
  loading: { marginVertical: 10 },
  fileButton: { marginTop: 10, backgroundColor: colors.page, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 12 },
  fileTitle: { color: colors.ink, fontSize: 14, fontWeight: "700" },
  fileName: { color: colors.muted, fontSize: 11, marginTop: 5 },
  consentRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 8 },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderColor: colors.border, borderWidth: 1, backgroundColor: colors.page, alignItems: "center", justifyContent: "center" },
  checkboxChecked: { backgroundColor: colors.primary, borderColor: colors.primary },
  checkboxTick: { color: "#FFFFFF", fontSize: 14, fontWeight: "900" },
  consentText: { flex: 1, color: colors.ink, fontSize: 12, lineHeight: 18 },
  actions: { gap: 10, marginTop: 15 },
  error: { color: colors.danger, backgroundColor: colors.dangerBg, borderRadius: 12, padding: 12, marginTop: 12, lineHeight: 19 },
  success: { color: colors.success, backgroundColor: colors.successBg, borderRadius: 12, padding: 12, marginTop: 12, lineHeight: 19 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(16,42,67,0.45)", justifyContent: "center", padding: 24 },
  modalCard: { backgroundColor: colors.surface, borderRadius: 18, padding: 16, maxHeight: "75%" },
  modalTitle: { color: colors.ink, fontSize: 17, fontWeight: "800", marginBottom: 8 },
  modalOption: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomColor: colors.border, borderBottomWidth: 1 },
  modalOptionText: { color: colors.ink, fontSize: 14, flex: 1 },
  modalCheck: { color: colors.primary, fontSize: 18, fontWeight: "800" },
  modalClose: { alignItems: "center", paddingVertical: 12, marginTop: 5 },
  modalCloseText: { color: colors.primaryDark, fontSize: 13, fontWeight: "800" },
});
