export interface CafeSummary {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  currency: string;
  taxPct: number;
  servicePct: number;
}

export interface MenuRepository {
  getCafeMenu(cafeId: string): Promise<{
    cafe: CafeSummary;
    categories: Array<{
      id: string;
      name: string;
      sortOrder: number;
      availableFrom: string | null;
      availableTo: string | null;
    }>;
    items: Array<{
      id: string;
      categoryId: string;
      name: string;
      description: string | null;
      priceMinor: number;
      imageUrl: string | null;
      dietType: 'veg' | 'non_veg' | 'egg';
      tags: string[];
      isAvailable: boolean;
      prepMinutes: number;
    }>;
  }>;
}

export interface PaymentGateway {
  readonly enabled: boolean;
  createPaymentIntent(orderId: string, amountMinor: number, currency: string): Promise<{
    redirectUrl: string | null;
    status: 'disabled' | 'pending';
  }>;
}
