import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PROTOTYPE_MENU_ITEMS, type PrototypeMenuItem } from './menu';

export type PrototypeOrderStatus = 'PENDING' | 'ACCEPTED' | 'READY' | 'SERVED';

export interface PrototypeOrderItem {
  itemId: string;
  name: string;
  quantity: number;
}

export interface PrototypeOrder {
  id: string;
  orderNumber: number;
  tableNumber: string;
  items: PrototypeOrderItem[];
  status: PrototypeOrderStatus;
  estimatedMinutes: number | null;
  createdAt: string;
  acceptedAt: string | null;
  readyAt: string | null;
}

interface PrototypeStoreState {
  nextOrderNumber: number;
  orders: PrototypeOrder[];
}

const STORE_FILE = path.join(os.tmpdir(), 'tabletap-prototype-orders.json');
const MENU_FILE = path.join(os.tmpdir(), 'tabletap-prototype-menu.json');

const globalForStore = globalThis as unknown as {
  __tableTapPrototypeStore?: PrototypeStoreState;
  __tableTapPrototypeMenu?: PrototypeMenuItem[];
};

function readFromDisk(): PrototypeStoreState | null {
  try {
    if (!fs.existsSync(STORE_FILE)) return null;
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as PrototypeStoreState;
    if (Array.isArray(parsed.orders) && typeof parsed.nextOrderNumber === 'number') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeToDisk(state: PrototypeStoreState): void {
  try {
    fs.writeFileSync(STORE_FILE, JSON.stringify(state), 'utf8');
  } catch {
    // Ignore disk write errors in read-only environments
  }
}

function readMenuFromDisk(): PrototypeMenuItem[] | null {
  try {
    if (!fs.existsSync(MENU_FILE)) return null;
    const raw = fs.readFileSync(MENU_FILE, 'utf8');
    const parsed = JSON.parse(raw) as PrototypeMenuItem[];
    if (Array.isArray(parsed)) return parsed;
    return null;
  } catch {
    return null;
  }
}

function writeMenuToDisk(items: PrototypeMenuItem[]): void {
  try {
    fs.writeFileSync(MENU_FILE, JSON.stringify(items), 'utf8');
  } catch {
    // Ignore disk write errors
  }
}

function getState(): PrototypeStoreState {
  if (!globalForStore.__tableTapPrototypeStore) {
    globalForStore.__tableTapPrototypeStore = readFromDisk() ?? {
      nextOrderNumber: 101,
      orders: [],
    };
  }
  return globalForStore.__tableTapPrototypeStore;
}

function getMenuState(): PrototypeMenuItem[] {
  if (!globalForStore.__tableTapPrototypeMenu) {
    const fromDisk = readMenuFromDisk();
    const defaultPriceMap = new Map(PROTOTYPE_MENU_ITEMS.map((item) => [item.id, item.price]));
    globalForStore.__tableTapPrototypeMenu = fromDisk
      ? fromDisk.map((item) => ({
          ...item,
          price: typeof item.price === 'number' ? item.price : (defaultPriceMap.get(item.id) ?? 0),
        }))
      : [...PROTOTYPE_MENU_ITEMS];
  }
  return globalForStore.__tableTapPrototypeMenu;
}

export function verifyPrototypeAdminPin(pin: string): boolean {
  const expected = process.env.PROTOTYPE_ADMIN_PIN ?? '123456';
  return pin === expected;
}

export function listMenuItems(): PrototypeMenuItem[] {
  return [...getMenuState()];
}

export function addMenuItem(input: {
  name: string;
  category: PrototypeMenuItem['category'];
  description: string;
  price: number;
  tag?: string;
}): PrototypeMenuItem {
  const items = getMenuState();
  const slugBase = input.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const id = `${slugBase || 'item'}-${Date.now().toString(36)}`;
  const newItem: PrototypeMenuItem = {
    id,
    name: input.name.trim(),
    category: input.category,
    description: input.description.trim(),
    price: input.price,
    ...(input.tag?.trim() ? { tag: input.tag.trim() } : {}),
  };
  items.unshift(newItem);
  writeMenuToDisk(items);
  return newItem;
}

export function deleteMenuItem(id: string): boolean {
  const items = getMenuState();
  const idx = items.findIndex((item) => item.id === id);
  if (idx === -1) return false;
  items.splice(idx, 1);
  writeMenuToDisk(items);
  return true;
}

export function listOrders(): PrototypeOrder[] {
  const state = getState();
  return [...state.orders].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export function getOrderById(id: string): PrototypeOrder | null {
  const state = getState();
  return state.orders.find((o) => o.id === id) ?? null;
}

export function createOrder(tableNumber: string, items: PrototypeOrderItem[]): PrototypeOrder {
  const state = getState();
  const order: PrototypeOrder = {
    id: crypto.randomUUID(),
    orderNumber: state.nextOrderNumber++,
    tableNumber: tableNumber.trim(),
    items,
    status: 'PENDING',
    estimatedMinutes: null,
    createdAt: new Date().toISOString(),
    acceptedAt: null,
    readyAt: null,
  };
  state.orders.push(order);
  writeToDisk(state);
  return order;
}

export function updateOrder(
  id: string,
  action: 'ACCEPT' | 'READY' | 'SERVED',
  estimatedMinutes?: number,
): PrototypeOrder | null {
  const state = getState();
  const order = state.orders.find((o) => o.id === id);
  if (!order) return null;

  const now = new Date().toISOString();
  if (action === 'ACCEPT') {
    order.status = 'ACCEPTED';
    order.estimatedMinutes = estimatedMinutes ?? 15;
    order.acceptedAt = now;
  } else if (action === 'READY') {
    order.status = 'READY';
    order.readyAt = now;
  } else if (action === 'SERVED') {
    order.status = 'SERVED';
  }

  writeToDisk(state);
  return order;
}
