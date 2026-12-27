export type CategorySlug = 'short-sleeve' | 'long-sleeve' | 'outerwear' | 'shorts' | 'trousers' | 'suits'

export interface ProductColor {
  id?: string
  name: string
  hex: string
  image: string
  hoverImage?: string
  gallery: string[]
  sizeStocks?: Record<string, number>
}

export interface Product {
  id: string
  slug: string
  sku: string
  name: string
  subtitle: string
  category: CategorySlug
  categoryLabel: string
  price: number
  compareAtPrice?: number
  images: string[]
  colors: ProductColor[]
  sizes: string[]
  material: string
  origin: string
  care: string
  description: string
  stock: number
  featured?: boolean
  isNew?: boolean
  bestSeller?: boolean
  soldCount: number
  ratingAvg?: number
  reviewCount?: number
}

export interface ProductReview {
  id: string
  productId: string
  authorName: string
  rating: number
  comment: string
  purchasedVariant: string
  photos: string[]
  verifiedPurchase: boolean
  isMine: boolean
  createdAt: string
  updatedAt: string
}

export interface ProductReviewsResponse {
  summary: {
    average: number
    count: number
    distribution: Record<number, number>
  }
  canReview: boolean
  purchasedVariant: string | null
  myReview: ProductReview | null
  reviews: ProductReview[]
}

export interface CartItem {
  key: string
  productId: string
  size: string
  color: string
  image: string
  quantity: number
}

export type OrderStatus = 'Pending' | 'Processing' | 'Shipping' | 'Delivered' | 'Cancelled'
export type PaymentStatus = 'Unpaid' | 'Paid' | 'COD' | 'Refunded' | 'Cancelled'

export interface OrderItem {
  productId: string
  name: string
  image: string
  size: string
  color: string
  price: number
  quantity: number
}

export interface VietQrInfo {
  bankCode: string
  bankName: string
  accountNo: string
  accountName: string
  amount: number
  transferMemo: string
  qrUrl: string
  expiresAt: string
  isSandbox: boolean
}

export interface OrderEvent {
  id: string
  status: OrderStatus | string
  title: string
  note?: string
  actor?: string
  createdAt: string
}

export interface PaymentGatewayInfo {
  provider: 'VNPay' | 'MoMo'
  mode: 'live' | 'sandbox'
  payUrl?: string | null
  note?: string
}

export interface Order {
  id: string
  code: string
  customerName: string
  customerEmail: string
  customerPhone: string
  address: string
  city: string
  paymentMethod: 'COD' | 'BankTransfer' | 'Card' | 'VNPay' | 'MoMo'
  paymentStatus: PaymentStatus
  transactionId?: string
  trackingCode?: string
  shippingCarrier?: string
  paymentToken?: string
  deliverySlot?: string
  giftWrap?: boolean
  subtotal: number
  discountAmount: number
  shippingFee: number
  total: number
  promoCode?: string
  status: OrderStatus
  createdAt: string
  items: OrderItem[]
  events?: OrderEvent[]
  vietQr?: VietQrInfo
  paymentGateway?: PaymentGatewayInfo
}

export interface ShippingQuote {
  fee: number
  baseFee: number
  freeShipApplied: boolean
  freeShipThreshold: number
  carrier: string
  zoneLabel: string
  estimatedDays: string
  weightGrams: number
  source: 'ghtk' | 'ghn' | 'zone-table' | string
}

export interface DiscountCode {
  id: string
  code: string
  type: 'percent' | 'fixed'
  value: number
  minOrder: number
  active: boolean
  usedCount: number
  description: string
}

export type UserRole = 'Admin' | 'Staff' | 'Customer'

export interface UserProfile {
  id: string
  fullName: string
  email: string
  phone: string
  address: string
  city: string
  role: UserRole
  tier: 'Atelier VIP' | 'Member'
  joinedAt: string
  totalSpent: number
}

export interface CategoryInfo {
  slug: CategorySlug
  name: string
  tagline: string
  image: string
}

export interface ContactInquiry {
  id: string
  name: string
  email: string
  phone: string
  topic: string
  message: string
  status: 'New' | 'Replied'
  createdAt: string
}

export interface ReturnRequest {
  id: string
  orderId: string
  orderCode: string
  customerName: string
  customerEmail: string
  type: 'exchange' | 'refund'
  reason: string
  photos: string[]
  status: 'Pending' | 'Approved' | 'Rejected' | 'Completed'
  adminNote: string
  createdAt: string
  updatedAt: string
}

export interface EmailLogEntry {
  id: string
  toEmail: string
  subject: string
  kind: 'password_reset' | 'order_confirmation' | 'order_status' | string
  previewText: string
  status: 'sent' | 'sandbox' | 'failed' | string
  provider: 'smtp' | 'sandbox' | string
  errorMessage?: string
  createdAt: string
}

export interface AdminDashboardStats {
  totalRevenue: number
  orderCount: number
  totalUnitsSold: number
  lowStockCount: number
  outOfStockVariants?: number
  inquiryCount: number
  monthlySeries: { month: string; revenue: number }[]
}
