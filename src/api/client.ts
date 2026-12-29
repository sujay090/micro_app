import type {
  AgentApplicationPage,
  DisbursementProof,
  EmployeeUser,
  MemberBranch,
  MemberFileUpload,
  MemberRegistrationAgent,
  MemberRegistrationPayload,
  MemberRecord,
  MemberSummary,
  MemberPortalDashboard,
  NewPersonalLoanApplication,
  OwnProfile,
  PersonalLoanApplication,
} from "./types";

const configuredApiBaseUrl =
  process.env.EXPO_PUBLIC_API_BASE_URL?.trim() || "http://10.0.2.2:3001";
const normalizedApiBaseUrl = configuredApiBaseUrl.replace(/\/+$/, "");
const API_BASE_URL = /\/api$/i.test(normalizedApiBaseUrl)
  ? normalizedApiBaseUrl
  : `${normalizedApiBaseUrl}/api`;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function getApiErrorMessage(body: unknown, status: number): string {
  if (body && typeof body === "object") {
    if ("message" in body && typeof body.message === "string") {
      return body.message;
    }
    if ("error" in body && typeof body.error === "string") {
      return body.error;
    }
  }
  return `Request failed (${status})`;
}

export async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  let response: Response;
  const requestUrl = `${API_BASE_URL}${path}`;
  try {
    response = await fetch(requestUrl, {
      ...options,
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
    });
  } catch (error) {
    throw new Error(
      `Could not connect to the API at ${requestUrl}${error instanceof Error ? ` (${error.message})` : ""}. Check the server and EXPO_PUBLIC_API_BASE_URL.`,
      { cause: error },
    );
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch (error) {
    if (!response.ok) {
      throw new ApiError(`Request failed (${response.status})`, response.status);
    }
    throw new Error("The API returned an invalid response.", { cause: error });
  }
  if (!response.ok) {
    throw new ApiError(getApiErrorMessage(body, response.status), response.status);
  }
  return body as T;
}

function requestMultipart<T>(path: string, body: FormData): Promise<T> {
  const requestUrl = `${API_BASE_URL}${path}`;
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", requestUrl);
    xhr.withCredentials = true;
    xhr.timeout = 120_000;
    xhr.setRequestHeader("Accept", "application/json");
    xhr.onload = () => {
      let responseBody: unknown;
      try {
        responseBody = JSON.parse(xhr.responseText);
      } catch (error) {
        if (xhr.status < 200 || xhr.status >= 300) {
          reject(new ApiError(`Request failed (${xhr.status})`, xhr.status));
        } else {
          reject(new Error("The API returned an invalid response.", { cause: error }));
        }
        return;
      }

      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new ApiError(getApiErrorMessage(responseBody, xhr.status), xhr.status));
        return;
      }
      resolve(responseBody as T);
    };
    xhr.onerror = () => {
      reject(
        new Error(
          `Could not connect to the API at ${requestUrl} (${xhr.statusText || "network request failed"}). Check the server and EXPO_PUBLIC_API_BASE_URL.`,
        ),
      );
    };
    xhr.ontimeout = () => {
      reject(new Error(`The API request timed out at ${requestUrl}.`));
    };
    xhr.onabort = () => {
      reject(new Error("The API upload was cancelled."));
    };
    xhr.send(body);
  });
}

export const authApi = {
  agentLogin(identifier: string, password: string) {
    return request<{ message: string; user: EmployeeUser }>("/auth/agent/login", {
      method: "POST",
      body: JSON.stringify(/^[+0-9() -]+$/.test(identifier)
        ? { mobile: identifier, password }
        : { identifier, password }),
    });
  },

  memberLogin(mobile: string, password: string) {
    return request<{ message: string; user: EmployeeUser }>("/auth/member/login", {
      method: "POST",
      body: JSON.stringify({ mobile, password }),
    });
  },

  login(identifier: string, password: string) {
    return request<{ message: string; user: EmployeeUser }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier, password }),
    });
  },

  currentUser() {
    return request<{ user: EmployeeUser }>("/auth/me");
  },

  profilePhoto() {
    return request<{ url: string | null; expires_in?: number }>("/auth/profile/photo");
  },

  async profile(): Promise<OwnProfile> {
    const result = await request<{ profile: OwnProfile }>("/auth/profile");
    return result.profile;
  },

  logout() {
    return request<{ message: string }>("/auth/logout", { method: "POST" });
  },
};

export const memberPortalApi = {
  getDashboard() {
    return request<MemberPortalDashboard>("/member-portal/dashboard");
  },
  getUpiConfig() {
    return request<{ upiId: string; payeeName: string }>(
      "/member-portal/upi-payment/config",
    );
  },
  submitUpiPayment(input: {
    accountNumber: string;
    amount: number;
    installmentNumber: number;
    utr: string;
    payerUpiId?: string;
    payerName?: string;
    memberNote?: string;
  }) {
    return request<{ claim: MemberPortalDashboard["upiPayments"][number] }>(
      "/member-portal/upi-payments",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    );
  },
};

export const agentMemberApi = {
  branches() {
    return request<{ data: MemberBranch[] }>("/branches");
  },
  registrationAgents() {
    return request<{ data: MemberRegistrationAgent[] }>("/members/registration-agents");
  },
  search(query: string, page = 1, limit = 30) {
    return request<{
      data: MemberSummary[];
      page: number;
      limit: number;
      total: number;
      total_pages: number;
    }>("/members/search", {
      method: "POST",
      body: JSON.stringify({ q: query, page, limit }),
    });
  },
  get(id: string) {
    return request<{ member: MemberRecord }>(`/members/${encodeURIComponent(id)}`);
  },
  getFileUrl(memberId: string, key: string, inline = false) {
    const query = new URLSearchParams({ key, inline: String(inline) });
    return request<{ url: string; expires_in: number }>(
      `/members/${encodeURIComponent(memberId)}/files/download?${query}`,
    );
  },
  create(input: MemberRegistrationPayload) {
    return request<{ member: MemberRecord }>("/members", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
  requestUpload(
    file: { contentType: string; size: number },
    category: "image" | "document",
  ) {
    return request<MemberFileUpload>("/members/files/upload", {
      method: "POST",
      body: JSON.stringify({
        category,
        content_type: file.contentType,
        content_length: file.size,
      }),
    });
  },
  uploadFile(
    file: { uri: string; name: string; contentType: string },
    upload: MemberFileUpload,
    onProgress: (fraction: number) => void,
  ): Promise<string> {
    const form = new FormData();
    const nativeForm = form as FormData & {
      append(key: string, value: string | { uri: string; name: string; type: string }): void;
    };
    for (const [name, value] of Object.entries(upload.fields)) {
      nativeForm.append(name, value);
    }
    nativeForm.append(upload.file_field, {
      uri: file.uri,
      name: file.name,
      type: file.contentType,
    });
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(upload.method, upload.url);
      xhr.withCredentials = false;
      xhr.timeout = 180_000;
      xhr.upload.onprogress = ({ loaded, total }) => {
        if (total > 0) onProgress(loaded / total);
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve(upload.key);
        else reject(new Error(`File upload failed (HTTP ${xhr.status}). Please try again.`));
      };
      xhr.onerror = () => reject(new Error("File upload failed. Check your connection and try again."));
      xhr.ontimeout = () => reject(new Error("File upload timed out. Please try again."));
      xhr.onabort = () => reject(new Error("File upload cancelled."));
      xhr.send(form);
    });
  },
};

export const loanAgentApi = {
  loanOfficers() {
    return request<{ employees: { id: string; name: string; employeeNumber?: string }[] }>("/personal-loan-officers");
  },

  listApplications(input: {
    page: number;
    limit: number;
    search?: string;
    status?: string;
  }) {
    const query = new URLSearchParams({
      page: String(input.page),
      limit: String(input.limit),
    });
    if (input.search) query.set("search", input.search);
    if (input.status) query.set("status", input.status);
    return request<AgentApplicationPage>(`/mobile/loan-applications?${query}`);
  },

  getApplication(id: string) {
    return request<{ application: PersonalLoanApplication }>(
      `/personal-loan-applications/${encodeURIComponent(id)}`,
    );
  },

  getProof(id: string) {
    return request<{ proof: DisbursementProof | null }>(
      `/personal-loan-applications/${encodeURIComponent(id)}/disbursement-proof`,
    );
  },

  async uploadProof(
    id: string,
    image: { uri: string; name: string; contentType: string },
  ) {
    const form = new FormData();
    const nativeForm = form as FormData & {
      append(key: string, value: string | { uri: string; name: string; type: string }): void;
    };
    nativeForm.append("file", {
      uri: image.uri,
      name: image.name,
      type: image.contentType,
    });
    return requestMultipart<{ proof: DisbursementProof }>(
      `/mobile/loan-applications/${encodeURIComponent(id)}/disbursement-proof/upload-image`,
      form,
    );
  },

  saveApplication(
    application: NewPersonalLoanApplication,
    status: "Draft" | "Pending Verification",
    existingId?: string,
  ) {
    return request<{ application: PersonalLoanApplication }>(
      existingId
        ? `/personal-loan-applications/${encodeURIComponent(existingId)}`
        : "/personal-loan-applications",
      {
        method: existingId ? "PATCH" : "POST",
        body: JSON.stringify({ application, status }),
      },
    );
  },

  createApplication(application: NewPersonalLoanApplication) {
    return this.saveApplication(application, "Pending Verification");
  },

};
