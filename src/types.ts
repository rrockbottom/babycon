export type ProductImage = { url: string; altText: string };

export type ProductCard = {
  id: string;
  name: string;
  slug: string;
  price: number;
  compareAtPrice: number | null;
  shortDescription: string | null;
  stock: number;
  variantStock?: Record<string, number>;
  sizes: string[];
  colors: string[];
  badges: string[];
  rating: number;
  reviewCount: number;
  isFeatured: boolean;
  isTopSelling?: boolean;
  soldCount: number;
  createdAt: string;
  returnsPolicy?: string | null;
  category: { name: string; slug: string };
  images: ProductImage[];
};

export type Review = {
  id: string;
  authorName: string;
  rating: number;
  title: string | null;
  body: string;
  createdAt: string;
  hidden?: boolean;
};

export type ProductDetail = ProductCard & {
  description: string;
  fabric: string | null;
  care: string | null;
  tags: string[];
  collections: { name: string; slug: string }[];
  reviews: Review[];
  related: ProductCard[];
};

export type Category = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image: string | null;
  sortOrder: number;
};

export type Collection = {
  id: string;
  name: string;
  slug: string;
  eyebrow: string | null;
  description: string | null;
  image: string | null;
  videoUrl: string | null;
  sortOrder: number;
  isFeatured: boolean;
};

export type Banner = {
  key: string;
  eyebrow: string | null;
  headline: string | null;
  body: string | null;
  image: string | null;
  mobileImage?: string | null;
  ctaLabel: string | null;
  ctaHref: string | null;
};

export type InstagramFeedItem = {
  id: string;
  kind: "video" | "post";
  url: string;
  caption: string | null;
};

export type OrderItem = {
  productId: string;
  name: string;
  slug: string;
  price: number;
  quantity: number;
  size?: string;
  color?: string;
  image?: string | null;
};

export type Order = {
  id: string;
  number: string;
  userId: string | null;
  email: string;
  customerName?: string;
  phone?: string;
  address?: string;
  subtotal: number;
  shipping: number;
  discount?: number;
  total: number;
  status: string;
  paymentMethod: string;
  paymentStatus?: "PENDING" | "PAID" | "REFUNDED";
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  receiptNumber?: string;
  reviewEmailSentAt?: string;
  paymentEmailSentAt?: string;
  shippingEmailSentAt?: string;
  items?: OrderItem[];
  createdAt: string;
};

export type Testimonial = {
  id: string;
  authorName: string;
  location: string | null;
  quote: string;
  rating: number;
  hidden?: boolean;
};

export type Faq = { id: string; question: string; answer: string; category: string | null };

export type ContactInfo = {
  email: string;
  phone: string;
  address: string;
  whatsapp: string;
  instagram: string;
  facebook: string;
  youtube: string;
  googleReviewUrl: string;
  shippingPolicy: string;
  returnsPolicy: string;
};

export type ShippingConfig = {
  fee: number;
  freeAbove: number;
  active: boolean;
};

export type HomeData = {
  categories: Category[];
  collections: Collection[];
  featured: ProductCard[];
  topSelling: ProductCard[];
  banners: Banner[];
  testimonials: Testimonial[];
  faqs: Faq[];
  movingSentences: string[];
  instagramFeed: InstagramFeedItem[];
};

export type ProductList = {
  items: ProductCard[];
  total: number;
  page: number;
  pages: number;
};
