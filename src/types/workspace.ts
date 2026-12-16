import type { Organization } from "./api.js";

type AuthenticationIdentity =
  | {
      type: "apiKey";
    }
  | {
      type: "oauth";
      accountId: string;
      scopes: string[];
    };

interface WorkspaceMembership extends Organization {
  role: string | null;
  status: "active" | "pending";
  isCurrent: boolean;
}

export interface WorkspaceContextResponse {
  currentWorkspace: Organization;
  /** Sent by APIs that report it themselves; older ones leave it out. */
  selectionRequired?: boolean;
  workspaces: WorkspaceMembership[];
  authentication: AuthenticationIdentity;
}

/** `list_workspaces` output: the API's workspace context, without a current workspace while none is selected. */
export interface WorkspaceListResponse {
  currentWorkspace: Organization | null;
  selectionRequired: boolean;
  workspaces: WorkspaceMembership[];
  authentication: AuthenticationIdentity;
}

export interface CreditsResponse {
  organization: Organization;
  includedAi?: { plan: string; unlimited: boolean } | null;
  credits: {
    remaining: number;
    granted: number;
    used: number;
    unlimited: boolean;
    overageAllowed: boolean;
    nextResetAt: string | null;
  } | null;
}

export interface WhoAmIResponse {
  workspace: Organization | null;
  selectionRequired: boolean;
  authentication: AuthenticationIdentity;
}
