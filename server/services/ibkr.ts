import https from "node:https";

const IBKR_GATEWAY_URL = process.env.IBKR_GATEWAY_URL || "https://localhost:5001";
const IBKR_ACCOUNT_ID = process.env.IBKR_ACCOUNT_ID || "";

const sslAgent = new https.Agent({ rejectUnauthorized: false });

async function ibkrFetch(path: string, options: RequestInit = {}): Promise<Response> {
  const url = `${IBKR_GATEWAY_URL}${path}`;
  return fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
    // @ts-ignore - Node fetch supports agent
    agent: sslAgent,
  });
}

export interface IbkrStatus {
  connected: boolean;
  authenticated: boolean;
  accountId: string | null;
}

export interface IbkrOrderResult {
  orderId: string;
  status: string;
}

export interface IbkrPosition {
  acctId: string;
  conid: number;
  contractDesc: string;
  position: number;
  mktPrice: number;
  mktValue: number;
  currency: string;
  avgCost: number;
  avgPrice: number;
  realizedPnl: number;
  unrealizedPnl: number;
  [key: string]: unknown;
}

export interface IbkrOrderParams {
  symbol: string;
  side: "BUY" | "SELL";
  quantity: number;
  orderType: "MKT" | "LMT" | "STP";
  limitPrice?: number;
  stopPrice?: number;
}

export interface IbkrCancelResult {
  success: boolean;
  message: string;
}

export interface IbkrOrderStatus {
  orderId: string;
  status: string;
  symbol: string;
  side: string;
  quantity: number;
  filledQuantity: number;
  avgFillPrice: number;
  orderType: string;
  [key: string]: unknown;
}

export async function checkIbkrStatus(): Promise<IbkrStatus> {
  try {
    const res = await ibkrFetch("/v1/api/iserver/auth/status", {
      method: "POST",
    });

    if (!res.ok) {
      return { connected: true, authenticated: false, accountId: null };
    }

    const data = await res.json() as Record<string, unknown>;
    return {
      connected: true,
      authenticated: !!data.authenticated,
      accountId: IBKR_ACCOUNT_ID || null,
    };
  } catch {
    return { connected: false, authenticated: false, accountId: null };
  }
}

export async function placeIbkrOrder(params: IbkrOrderParams): Promise<IbkrOrderResult> {
  try {
    const accountId = IBKR_ACCOUNT_ID;
    if (!accountId) {
      return { orderId: "", status: "error: IBKR_ACCOUNT_ID not configured" };
    }

    const orderPayload: Record<string, unknown> = {
      acctId: accountId,
      conid: 0,
      secType: "STK",
      orderType: params.orderType,
      side: params.side,
      quantity: params.quantity,
      tif: "DAY",
      ticker: params.symbol,
    };

    if (params.orderType === "LMT" && params.limitPrice != null) {
      orderPayload.price = params.limitPrice;
    }
    if (params.orderType === "STP" && params.stopPrice != null) {
      orderPayload.auxPrice = params.stopPrice;
    }

    const res = await ibkrFetch(`/v1/api/iserver/account/${accountId}/orders`, {
      method: "POST",
      body: JSON.stringify({ orders: [orderPayload] }),
    });

    if (!res.ok) {
      const errText = await res.text();
      return { orderId: "", status: `error: ${res.status} - ${errText}` };
    }

    const data = await res.json() as Array<Record<string, unknown>>;
    const first = Array.isArray(data) ? data[0] : data;

    return {
      orderId: String(first?.order_id || first?.orderId || ""),
      status: String(first?.order_status || first?.orderStatus || "submitted"),
    };
  } catch (err) {
    return {
      orderId: "",
      status: `error: gateway not reachable - ${(err as Error).message}`,
    };
  }
}

export async function getIbkrPositions(): Promise<IbkrPosition[]> {
  try {
    const accountId = IBKR_ACCOUNT_ID;
    if (!accountId) {
      return [];
    }

    const res = await ibkrFetch(`/v1/api/portfolio/${accountId}/positions/0`, {
      method: "GET",
    });

    if (!res.ok) {
      return [];
    }

    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export async function cancelIbkrOrder(ibkrOrderId: string): Promise<IbkrCancelResult> {
  try {
    const accountId = IBKR_ACCOUNT_ID;
    if (!accountId) {
      return { success: false, message: "IBKR_ACCOUNT_ID not configured" };
    }

    const res = await ibkrFetch(`/v1/api/iserver/account/${accountId}/order/${ibkrOrderId}`, {
      method: "DELETE",
    });

    if (!res.ok) {
      const errText = await res.text();
      return { success: false, message: `${res.status} - ${errText}` };
    }

    const data = await res.json() as Record<string, unknown>;
    return {
      success: true,
      message: String(data?.msg || data?.message || "Order cancelled"),
    };
  } catch (err) {
    return {
      success: false,
      message: `gateway not reachable - ${(err as Error).message}`,
    };
  }
}

export async function getIbkrOrderStatus(ibkrOrderId: string): Promise<IbkrOrderStatus | null> {
  try {
    const res = await ibkrFetch("/v1/api/iserver/account/orders", {
      method: "GET",
    });

    if (!res.ok) {
      return null;
    }

    const data = await res.json() as { orders?: Array<Record<string, unknown>> };
    const orders = data?.orders || (Array.isArray(data) ? data : []);
    const match = orders.find(
      (o: Record<string, unknown>) =>
        String(o.orderId) === ibkrOrderId || String(o.order_id) === ibkrOrderId
    );

    if (!match) return null;

    return {
      orderId: String(match.orderId || match.order_id || ""),
      status: String(match.status || match.orderStatus || "unknown"),
      symbol: String(match.ticker || match.symbol || ""),
      side: String(match.side || ""),
      quantity: Number(match.totalSize || match.quantity || 0),
      filledQuantity: Number(match.filledQuantity || match.filled || 0),
      avgFillPrice: Number(match.avgPrice || match.avgFillPrice || 0),
      orderType: String(match.orderType || ""),
      ...match,
    };
  } catch {
    return null;
  }
}
