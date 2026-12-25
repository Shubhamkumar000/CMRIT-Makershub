export interface InventoryItem {
  id: string;
  name: string;
  description: string;
  fee: number;
  cmritFee: number;
  quantity: number;
  available: number;
  image?: string;
}
