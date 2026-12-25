import type { Organization } from "./api.js";

interface GeoProject {
  id: string;
  isPitch?: boolean;
  projectType?: "business" | "publication";
  name: string;
  brandSettingsId: string;
  createdAt: string;
}

export interface ProjectListResponse {
  projects: GeoProject[];
  organization: Organization;
}

export interface ProjectResponse {
  project: GeoProject;
  organization: Organization;
}

export interface ProjectDeleteResponse {
  id: string;
  organization: Organization;
}

export interface CreateProjectRequest {
  projectType?: GeoProject["projectType"];
  name: string;
  brandSettingsId?: string;
  startScan?: boolean;
  analyticsOnly?: boolean;
  websiteUrl?: string;
}

export interface UpdateProjectRequest {
  projectType?: GeoProject["projectType"];
  name?: string;
  brandSettingsId?: string;
}
