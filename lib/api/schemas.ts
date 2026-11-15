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

const brandRef = z.object({ slug: z.string(), name: z.string() });

const brandTile = z.object({
  slug: z.string(),
  name: z.string(),
  categorySlug: z.string(),
  productCount: z.number(),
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

export const navigationSchema = z.object({
  categories: z.array(
    z.object({
      slug: z.string(),
      name: z.string(),
      productCount: z.number(),
      brands: z.array(brandRef),
      featured: productSchema.nullable(),
    }),
  ),
  topBrands: z.array(brandRef.extend({ categorySlug: z.string() })),
  regions: z.array(z.object({ code: z.string(), productCount: z.number() })),
  currencies: z.array(z.object({ code: z.string(), rate: z.number() })),
  paymentMethods: z.array(z.string()),
});
export type Navigation = z.infer<typeof navigationSchema>;
export type NavCategory = Navigation["categories"][number];
export type Currency = Navigation["currencies"][number];

export const searchSchema = z.object({
  query: z.string(),
  categories: z.array(z.object({ slug: z.string(), name: z.string(), productCount: z.number() })),
  products: z.array(productSchema),
});
export type SearchResult = z.infer<typeof searchSchema>;

type TreeNode = { slug: string; children: TreeNode[] };
const treeNode: z.ZodType<TreeNode> = z.lazy(() => z.object({ slug: z.string(), children: z.array(treeNode) }));
export const sitemapSchema = z.object({
  tree: z.array(treeNode),
  products: z.array(z.object({ slug: z.string(), lastUpdatedAt: z.string().nullable() })),
});
export type SitemapData = z.infer<typeof sitemapSchema>;
