export type EmployeeUser = {
  id: string;
  email: string;
  name: string;
  role: "admin" | "employee" | "member";
  permissions: string[];
};

export type MemberSummary = {
  id: string;
  member_number: string;
  first_name: string;
  last_name: string;
  mobile_number: string;
  registration_date: string | null;
  status: string;
  branch_name: string;
  registered_by_employee_name: string | null;
  registered_by_employee_number: string | null;
};

export type MemberRecord = MemberSummary & {
  father_or_husband_name?: string;
  date_of_birth?: string;
  gender?: string;
  marital_status?: string | null;
  alternate_mobile_number?: string | null;
  email?: string | null;
  present_address?: string | null;
  kyc_status?: string;
  registration_status?: string;
  photograph_reference?: string | null;
  id_proof_reference?: string | null;
  identity_proof_type?: string | null;
  identity_proof_number_masked?: string | null;
  pan_masked?: string | null;
  kyc_document_references?: string[];
};

export type MemberBranch = {
  id: string;
  name: string;
  is_default: boolean;
  is_active: boolean;
};

export type MemberRegistrationAgent = {
  id: string;
  employee_number: string;
  first_name: string;
  last_name: string;
};

export type MemberFileUpload = {
  method: "POST";
  file_field: "file";
  key: string;
  url: string;
  fields: Record<string, string>;
  expires_in: number;
};

export type MemberRegistrationPayload = {
  first_name: string;
  last_name: string;
  father_or_husband_name: string;
  date_of_birth: string;
  gender: "male" | "female" | "other" | "prefer_not_to_say";
  mobile_number: string;
  marital_status?: string | null;
  alternate_mobile_number?: string | null;
  email: string;
  initial_password: string;
  photograph_reference?: string | null;
  registration_date?: string;
  registration_status?: string;
  member_status?: string;
  registered_by_employee_id?: string | null;
  branch_id?: string;
  present_address?: string | null;
  identity_proof_type?: string | null;
  identity_proof_number?: string | null;
  pan?: string;
  id_proof_reference?: string | null;
  kyc_document_references?: string[];
};

export type MemberPortalDashboard = {
  profile: {
    memberNumber: string;
    name: string;
    mobileNumber: string;
    email: string | null;
    registrationStatus: string;
    registrationDate: string;
    branch: string;
  };
  applications: {
    applicationNumber: string;
    status: string;
    requestedAmount: number;
    applicationDate: string;
    submittedAt: string | null;
  }[];
  loans: {
    accountNumber: string;
    applicationNumber: string;
    loanDate: string;
    principal: number;
    payable: number;
    paid: number;
    outstanding: number;
    status: "Active" | "Closed";
    nextDueDate: string | null;
  }[];
  installments: {
    accountNumber: string;
    installmentNumber: number;
    dueDate: string;
    amount: number;
    paidAmount: number;
    outstanding: number;
    status: string;
  }[];
  payments: {
    accountNumber: string;
    date: string;
    amount: number;
    paymentMethod: string;
    reference: string | null;
  }[];
  upiPayments: {
    id: string;
    accountNumber: string;
    memberId: string;
    memberName: string;
    memberNumber: string;
    amount: number;
    selectedInstallmentNumber: number | null;
    utr: string;
    status: "Pending" | "Verified" | "Rejected";
    payerUpiId: string | null;
    payerName: string | null;
    memberNote: string | null;
    submittedAt: string;
    reviewedByName: string | null;
    reviewedAt: string | null;
    rejectionReason: string | null;
  }[];
};

export type ApplicationStatus =
  | "Draft"
  | "Pending Verification"
  | "Pending Approval"
  | "Approved"
  | "Pending Disbursement"
  | "Disbursement Rejected"
  | "Rejected"
  | "Returned for Correction"
  | "Disbursed";

export type AgentApplicationSummary = {
  id: string;
  status: ApplicationStatus;
  applicantName: string;
  memberId: string;
  mobileNumber: string;
  branch: string;
  requestedAmount: number;
  applicationDate: string;
  submittedAt: string;
  assignedEmployee: string;
  applicationDecisionByName: string | null;
  applicationDecisionAt: string | null;
  disbursementProofStatus: "Pending Upload" | "Uploaded" | null;
};

export type AgentApplicationPage = {
  data: AgentApplicationSummary[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export type PersonalLoanApplication = AgentApplicationSummary & {
  purpose: string;
  loan: {
    product: string;
    duration: number;
    durationUnit: string;
    remarks: string;
  };
  member: {
    registrationDate: string;
    kycStatus: string;
    address: string;
  };
  repayment: {
    frequency: string;
    firstRepaymentDate: string;
    numberOfInstalments: number;
  };
  applicationDecision: "Accepted" | "Rejected" | null;
  applicationDecisionByName: string | null;
  applicationDecisionAt: string | null;
  disbursementDecision: "Approved" | "Rejected" | null;
  disbursementDecisionByName: string | null;
  disbursementDecisionAt: string | null;
  activity: { action: string; actor: string; date: string; note?: string }[];
};

export type DisbursementProof = {
  id: string;
  fileName: string;
  contentType: "image/jpeg" | "image/png" | "image/webp";
  fileSize: number;
  status: "Uploaded";
  uploadedByName: string;
  uploadedAt: string;
  downloadUrl: string;
  expiresIn: number;
};

export type NewPersonalLoanApplication = {
  loanType: "Personal";
  memberRecordId: string;
  applicantName: string;
  memberId: string;
  mobileNumber: string;
  branch: string;
  requestedAmount: number;
  purpose: string;
  applicationDate: string;
  assignedEmployee: string;
  member: { registrationDate: string; kycStatus: string; address: string };
  loan: {
    product: string;
    duration: number;
    durationUnit: "Days" | "Weeks" | "Fortnights" | "Months";
    remarks: string;
  };
  interest: {
    method: "Flat" | "Reducing Balance";
    annualRate: number;
    processingFee: number;
    insuranceCharge: number;
    otherCharges: number;
    penaltyAmount: number;
    estimatedInterest: number;
    estimatedTotalRepayment: number;
    estimatedInstalment: number;
  };
  repayment: {
    frequency: "Daily" | "Weekly" | "Fortnightly" | "Monthly" | "Custom";
    customIntervalDays?: number;
    firstRepaymentDate: string;
    numberOfInstalments: number;
    gracePeriod: string;
    nonWorkingDayAdjustment: string;
    roundingMethod: string;
  };
  guarantor: {
    name: string;
    relationship: string;
    mobileNumber: string;
    address: string;
    identityVerificationStatus: string;
  };
  documents: {
    name: string;
    type: string;
    size: number;
    category?: string;
  }[];
};

export type OwnProfile = {
  role: "employee" | "member";
  name: string;
  profile_number: string;
  status: string;
  mobile_number: string | null;
  email: string | null;
  branch_name: string | null;
  start_date: string | null;
  date_of_birth?: string | null;
  gender?: string | null;
  present_address?: string | null;
  permanent_address?: string | null;
  district?: string | null;
  state?: string | null;
  pin_code?: string | null;
  village_town?: string | null;
  alternate_mobile_number?: string | null;
  registration_status?: string | null;
  registered_by?: string | null;
  kyc_status?: string | null;
  father_or_husband_name?: string | null;
  marital_status?: string | null;
  occupation?: string | null;
  department?: string | null;
  designation?: string | null;
  employment_type?: string | null;
  reporting_manager?: string | null;
  probation_period?: string | null;
  emergency_contact?: string | null;
};
