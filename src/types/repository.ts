import type { z } from "zod";
import type { selectRepositoriesSchema, updateRepositorySchema } from "../schemas/integration.js";
import type { Organization } from "./api.js";

export type UpdateRepositoryRequest = Omit<z.infer<typeof updateRepositorySchema>, "integrationId">;
export type SelectRepositoriesRequest = z.infer<typeof selectRepositoriesSchema>;
export interface SelectRepositoriesResponse {
  organization: Organization;
  selectedRepositoryIds: string[];
}

interface Repository {
  id: string;
  owner: string;
  repo: string;
  defaultBranch: string | null;
  enabled: boolean;
  outputs: Array<
    NonNullable<UpdateRepositoryRequest["output"]> & { enabled: boolean; reviewProcess: "direct" | "pull_request" }
  >;
}

export interface RepositoryListResponse {
  organization: Organization;
  repositories: Repository[];
}

export interface RepositoryResponse {
  organization: Organization;
  repository: Repository;
}

export interface RepositoryCatalogResponse {
  organization: Organization;
  incomplete: boolean;
  repositories: Array<{ id: string; fullName: string; private: boolean; defaultBranch: string; selected: boolean }>;
}

export interface SocialAccountListResponse {
  organization: Organization;
  accounts: Array<{ id: string; provider: string; displayName: string; username: string }>;
}
