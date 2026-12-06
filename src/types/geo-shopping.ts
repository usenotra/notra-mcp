import type { Organization } from "./api.js";
import type { GeoWindowParams } from "./geo-common.js";

export interface GeoShoppingParams extends GeoWindowParams {
  scanId?: string;
  promptId?: string;
}

export type GeoShoppingIssueKind = "price" | "stock";

/** Fields every shopping report shares: the sampled answers behind its rates. */
export interface GeoShoppingSample {
  runs: number;
  runsWithProducts: number;
  prompts: number;
  organization: Organization;
}

export interface GeoShoppingProductsResponse extends GeoShoppingSample {
  products: Array<{
    title: string;
    brand: string | null;
    own: boolean;
    runs: number;
    visibilityRate: number;
    prompts: number;
    avgPosition: number;
    carded: number;
    mentioned: number;
    merchants: Array<{
      merchant: string;
      label: string | null;
      offers: number;
      price: number | null;
      currency: string | null;
      link: string | null;
      issues: GeoShoppingIssueKind[];
      pagePrice: number | null;
    }>;
    topPrompts: Array<{ prompt: string; runs: number }>;
    minPrice: number | null;
    maxPrice: number | null;
    currency: string | null;
    rating: number | null;
    reviews: number | null;
    link: string | null;
    lastSeenAt: string;
  }>;
}

export interface GeoShoppingBrandsResponse extends GeoShoppingSample {
  brands: Array<{
    brand: string;
    own: boolean;
    runs: number;
    visibilityRate: number;
    avgPosition: number;
    products: number;
    carded: number;
    mentioned: number;
  }>;
}

export interface GeoShoppingMerchantsResponse extends GeoShoppingSample {
  merchants: Array<{
    merchant: string;
    offers: number;
    share: number;
    runs: number;
    products: number;
    avgPosition: number;
    issues: number;
  }>;
}

export interface GeoShoppingIssuesResponse extends GeoShoppingSample {
  checkedOffers: number;
  issues: Array<{
    scanId: string;
    link: string;
    title: string;
    merchant: string | null;
    issues: GeoShoppingIssueKind[];
    shownPrice: number | null;
    shownCurrency: string | null;
    merchantPrice: number | null;
    regularPrice: number | null;
    merchantCurrency: string | null;
    availability: string | null;
    checkedAt: string;
  }>;
}
