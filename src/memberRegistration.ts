export type RegistrationForm = {
  firstName: string;
  lastName: string;
  guardianName: string;
  dateOfBirth: string;
  gender: string;
  maritalStatus: string;
  mobileNumber: string;
  alternateMobile: string;
  email: string;
  initialPassword: string;
  confirmPassword: string;
  registrationBranch: string;
  registeredByEmployeeId: string;
  presentAddress: string;
  aadhaarNumber: string;
  panNumber: string;
};

export type FileField =
  | "photograph"
  | "idProof"
  | "panCard"
  | "aadhaarCard";

export function localDate(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function createInitialForm(employeeId: string, branchId = ""): RegistrationForm {
  return {
    firstName: "",
    lastName: "",
    guardianName: "",
    dateOfBirth: "",
    gender: "",
    maritalStatus: "",
    mobileNumber: "",
    alternateMobile: "",
    email: "",
    initialPassword: "",
    confirmPassword: "",
    registrationBranch: branchId,
    registeredByEmployeeId: employeeId,
    presentAddress: "",
    aadhaarNumber: "",
    panNumber: "",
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

export type FieldKey = keyof RegistrationForm | FileField;
export type FieldErrors = Partial<Record<FieldKey, string>>;

function validPhone(value: string) {
  return value.length <= 20 && /^\+?[0-9][0-9 ()-]*$/.test(value) && value.replace(/\D/g, "").length >= 7;
}

// Insert errors in display order so Save can take the user to the first invalid field.
export function validateRegistration(
  form: RegistrationForm,
  agents: readonly { id: string }[],
): FieldErrors {
  const errors: FieldErrors = {};
  if (agents.length && !agents.some(agent => agent.id === form.registeredByEmployeeId)) {
    errors.registeredByEmployeeId = "Select an active registration employee.";
  }
  if (!form.firstName.trim()) errors.firstName = "Enter the member’s first name.";
  if (!form.lastName.trim()) errors.lastName = "Enter the member’s last name.";
  if (!form.guardianName.trim()) errors.guardianName = "Enter the father’s or husband’s name.";
  if (!isValidDate(form.dateOfBirth)) errors.dateOfBirth = "Select a valid date of birth.";
  else if (form.dateOfBirth > localDate()) errors.dateOfBirth = "Birth dates cannot be in the future.";
  if (!form.gender) errors.gender = "Select the member’s gender.";
  if (!validPhone(form.mobileNumber.trim())) errors.mobileNumber = "Enter a valid mobile number with at least 7 digits.";
  if (form.alternateMobile.trim() && !validPhone(form.alternateMobile.trim())) {
    errors.alternateMobile = "Enter a valid alternate number with at least 7 digits.";
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = "Enter a valid email address.";
  if (form.aadhaarNumber && !/^\d{12}$/.test(form.aadhaarNumber)) {
    errors.aadhaarNumber = "Aadhaar number must contain exactly 12 digits.";
  }
  if (form.initialPassword.length < 4 || form.initialPassword.length > 8) {
    errors.initialPassword = "Use 4 to 8 characters.";
  }
  if (!form.confirmPassword) errors.confirmPassword = "Re-enter the password.";
  else if (form.confirmPassword !== form.initialPassword) errors.confirmPassword = "The passwords do not match.";
  return errors;
}

const apiFields: Record<string, FieldKey> = {
  first_name: "firstName", last_name: "lastName", father_or_husband_name: "guardianName",
  date_of_birth: "dateOfBirth", gender: "gender", marital_status: "maritalStatus",
  mobile_number: "mobileNumber", alternate_mobile_number: "alternateMobile", email: "email",
  initial_password: "initialPassword", branch_id: "registrationBranch",
  registered_by_employee_id: "registeredByEmployeeId", present_address: "presentAddress",
  identity_proof_number: "aadhaarNumber", pan: "panNumber", photograph_reference: "photograph",
  id_proof_reference: "idProof",
};

export function registrationErrorField(message: string): FieldKey | undefined {
  const field = message.match(/\bbody\/([a-z_]+)/i)?.[1];
  if (field && Object.hasOwn(apiFields, field)) return apiFields[field];
  if (/birth date|date of birth/i.test(message)) return "dateOfBirth";
  if (/registration agent/i.test(message)) return "registeredByEmployeeId";
  if (/active branch not found/i.test(message)) return "registrationBranch";
  if (/alternate mobile/i.test(message)) return "alternateMobile";
  if (/mobile number/i.test(message)) return "mobileNumber";
  if (/\bemail\b/i.test(message)) return "email";
}
