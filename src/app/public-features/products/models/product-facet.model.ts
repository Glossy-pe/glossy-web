export interface ProductFacetValue {
  id: number;
  name: string;
  slug: string;
  groupId: number;
  productCount?: number;
}

export interface ProductFacetGroup {
  id: number;
  name: string;
  slug: string;
  values: ProductFacetValue[];
}

export interface BrandFilterOption {
  id: number;
  name: string;
  productCount: number;
}

export interface PriceRangeOption {
  min: number | null;
  max: number | null;
}

export interface RatingFilterOption {
  minStars: number;
  productCount: number;
}

export interface CatalogFiltersResponse {
  brands: BrandFilterOption[];
  priceRange: PriceRangeOption;
  facetGroups: ProductFacetGroup[];
  ratings: RatingFilterOption[];
}
