import { z } from "zod";

/** Shapes of the backend's /v3 responses (api repo: app/Http/Controllers/V3). */

export const productSchema = z.object({
  id: z.number(),
  slug: z.string(),
  name: z.string(),
  image: z.string().nullable(),
  brand: z.object({ slug: z.string(), name: z.string() }),
  category: z.object({ slug: z.string(), name: z.string() }),
  faceValue: z.object({ amount: z.number(), unit: z.string() }).nullable(),
  region: z.string().nullable(),
  price: z.number(),
  priceBeforeDiscount: z.number().nullable(),
  discountPercent: z.number().nullable(),
  currency: z.literal("USD"),
});
export type Product = z.infer<typeof productSchema>;

const brandRef = z.object({ slug: z.string(), name: z.string(), image: z.string().nullable().optional() });

const brandTile = z.object({
  slug: z.string(),
  name: z.string(),
  categorySlug: z.string(),
  productCount: z.number(),
  image: z.string().nullable().optional(),
});
export type BrandTile = z.infer<typeof brandTile>;

export const homeSchema = z.object({
  stats: z.object({ products: z.number(), brands: z.number() }),
  hero: z.object({ products: z.array(productSchema) }),
  categories: z.array(
    z.object({ slug: z.string(), name: z.string(), productCount: z.number(), brandCount: z.number(), brands: z.array(brandRef) }),
  ),
  featuredBrands: z.array(brandTile.extend({ fromPrice: z.number().nullable() })),
  bestSellers: z.object({
    tabs: z.array(z.object({ slug: z.string(), name: z.string().nullable(), products: z.array(productSchema) })),
  }),
  promo: z
    .object({
      category: z.object({ slug: z.string(), name: z.string(), productCount: z.number(), brandCount: z.number() }),
      products: z.array(productSchema),
    })
    .nullable(),
  platforms: z.array(brandTile),
  offers: z.object({ endsAt: z.string().nullable(), products: z.array(productSchema) }),
  directTopup: z.object({
    brands: z.array(z.object({ slug: z.string(), categorySlug: z.string(), name: z.string(), image: z.string().nullable() })),
  }),
  newArrivals: z.object({ products: z.array(productSchema) }),
  regions: z.array(z.object({ code: z.string(), productCount: z.number() })),
  budgets: z.array(z.object({ min: z.number(), max: z.number().nullable(), productCount: z.number() })),
  brandValues: z.object({ tabs: z.array(z.object({ brand: brandTile, products: z.array(productSchema) })) }),
  globalCards: z.object({ products: z.array(productSchema) }),
  categoryBrands: z.array(
    z.object({
      category: z.object({ slug: z.string(), name: z.string(), brandCount: z.number() }),
      brands: z.array(brandTile.extend({ fromPrice: z.number().nullable() })),
    }),
  ),
  denominationSections: z
    .array(
      z.object({
        kind: z.enum(["brand", "region", "budget"]),
        key: z.string(),
        name: z.string().nullable(),
        brand: brandTile.nullable(),
        region: z.string().nullable(),
        min: z.number().nullable(),
        max: z.number().nullable(),
        products: z.array(productSchema),
      }),
    )
    .default([]),
  campaign: z
    .object({
      key: z.string(),
      releaseAt: z.string().nullable(),
      released: z.boolean(),
      endsAt: z.string().nullable(),
      brand: brandTile,
      products: z.array(productSchema),
    })
    .nullable(),
});
export type Home = z.infer<typeof homeSchema>;

export const contentSchema = z.object({ page: z.string(), html: z.string() });

export const navigationSchema = z.object({
  categories: z.array(
    z.object({
      slug: z.string(),
      name: z.string(),
      productCount: z.number(),
      brands: z.array(brandRef),
      featured: productSchema.nullable(),
      popular: z.array(productSchema).default([]),
    }),
  ),
  topBrands: z.array(brandRef.extend({ categorySlug: z.string() })),
  regions: z.array(z.object({ code: z.string(), productCount: z.number() })),
  currencies: z.array(z.object({ code: z.string(), rate: z.number() })),
  paymentMethods: z.array(z.object({ id: z.number(), name: z.string() })),
});
export type Navigation = z.infer<typeof navigationSchema>;
export type NavCategory = Navigation["categories"][number];
export type Currency = Navigation["currencies"][number];

const brandHit = z.object({ slug: z.string(), name: z.string(), categorySlug: z.string(), count: z.number(), image: z.string().nullable().optional() });

export const searchSchema = z.object({
  query: z.string(),
  corrected: z.string().nullable(),
  total: z.number(),
  categories: z.array(z.object({ slug: z.string(), name: z.string(), productCount: z.number() })),
  brands: z.array(brandHit),
  trending: z.array(z.object({ slug: z.string(), name: z.string(), categorySlug: z.string(), image: z.string().nullable().optional() })),
  products: z.array(productSchema),
});
export type SearchResult = z.infer<typeof searchSchema>;

/** GET /v3/search: one page of results with facet counts (the /shop page). */
export const searchResultsSchema = z.object({
  query: z.string(),
  corrected: z.string().nullable(),
  total: z.number(),
  page: z.number(),
  perPage: z.number(),
  sort: z.string(),
  applied: z.object({
    category: z.array(z.string()),
    brand: z.array(z.string()),
    brandCountry: z.array(z.string()),
    subBrand: z.array(z.string()),
    region: z.array(z.string()),
    type: z.array(z.string()),
    price: z.string().nullable(),
    sale: z.boolean(),
  }),
  products: z.array(productSchema),
  facets: z.object({
    categories: z.array(z.object({ slug: z.string(), name: z.string(), count: z.number() })),
    brands: z.array(brandHit),
    subBrands: z.array(z.object({ slug: z.string(), name: z.string(), count: z.number() })).default([]),
    regions: z.array(z.object({ code: z.string(), count: z.number() })),
    types: z.array(z.object({ key: z.string(), count: z.number() })),
    prices: z.array(z.object({ min: z.number(), max: z.number().nullable(), count: z.number() })),
    sale: z.number(),
  }),
  spotlight: z
    .object({
      brand: z.object({ slug: z.string(), name: z.string(), categorySlug: z.string(), image: z.string().nullable().optional() }),
      count: z.number(),
      fromPrice: z.number(),
      regions: z.array(z.string()),
      top: productSchema,
    })
    .nullable(),
  related: z.array(z.string()),
});
export type SearchResults = z.infer<typeof searchResultsSchema>;

type TreeNode = { slug: string; children: TreeNode[] };
const treeNode: z.ZodType<TreeNode> = z.lazy(() => z.object({ slug: z.string(), children: z.array(treeNode) }));
export const sitemapSchema = z.object({
  tree: z.array(treeNode),
  products: z.array(z.object({ slug: z.string(), lastUpdatedAt: z.string().nullable() })),
});
export type SitemapData = z.infer<typeof sitemapSchema>;

/** GET /v3/product/{slug}: the product page. */
export const productPageSchema = z.object({
  product: productSchema,
  seo: z.object({ title: z.string().nullable(), description: z.string().nullable(), keywords: z.string().nullable(), image: z.string().nullable() }),
  brand: brandTile,
  about: z.string().nullable(),
  redeem: z.string().nullable(),
  regions: z.array(z.object({ code: z.string().nullable(), count: z.number(), slug: z.string() })),
  amounts: z.array(productSchema),
  related: z.array(productSchema),
  qtyLimit: z.number(),
});
export type ProductPage = z.infer<typeof productPageSchema>;

/** GET /v3/product/{slug}/stock: v2's live stock check. */
export const stockSchema = z.object({
  inStock: z.boolean(),
  currentPrice: z.union([z.string(), z.number()]).transform(Number),
  newPrice: z.union([z.string(), z.number()]).transform(Number),
  priceChanged: z.boolean(),
});
export type Stock = z.infer<typeof stockSchema>;

