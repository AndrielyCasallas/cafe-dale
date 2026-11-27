import type { ApiUser, Evidence, Farm, Harvest, Price, Snapshot } from "./model";

export const API_URL = import.meta.env["VITE_API_URL"] || "http://localhost:8080/api";

export interface AuthSession {
  token: string;
  user: ApiUser;
}

interface ApiRegion {
  id: number;
  nombre: string;
  departamento: string;
}

interface ApiFarm {
  id: number;
  productor_id: number;
  region_id: number;
  nombre_finca: string;
  vereda?: string | null;
  altitud_msnm: number;
  hectareas_cafe?: number | null;
  certificaciones?: string | null;
  productor?: ApiUser;
  region?: ApiRegion;
}

interface ApiEvidence {
  id: number;
  cosecha_fase_id: number;
  tipo_evidencia: "foto" | "audio" | "texto";
  titulo?: string | null;
  contenido_texto?: string | null;
  archivo_url?: string | null;
  duracion_segundos?: number | null;
  created_at: string;
}

interface ApiPhase {
  id: number;
  numero_fase: number;
  fecha_inicio: string;
  fecha_fin?: string | null;
  peso_entrada_kg?: number | null;
  peso_salida_kg?: number | null;
  observaciones?: string | null;
  datos_tecnicos?: Record<string, unknown> | null;
  evidencias?: ApiEvidence[];
}

interface ApiPrice {
  id: number;
  cosecha_id: number;
  vendedor_id: number;
  comprador_id: number;
  peso_negociado_kg: number;
  unidad_referencia: Price["unit"];
  precio_por_kg: number;
  moneda: string;
  notas_transaccion?: string | null;
  fecha_transaccion: string;
}

interface ApiHarvest {
  id: number;
  codigo_cosecha: string;
  finca_id: number;
  productor_id: number;
  variedad: string;
  proceso: string;
  peso_actual_kg: number;
  fase_actual: number;
  fecha_inicio: string;
  finca?: ApiFarm;
  productor?: ApiUser;
  fases?: ApiPhase[];
  trazabilidad_precios?: ApiPrice[];
}

interface ApiHarvestDetail extends ApiHarvest {
  trazabilidad_precios?: ApiPrice[];
}

export interface ApiParticipant {
  id: number;
  nombre_completo: string;
  rol: ApiUser["rol"];
}

export function harvestRequest(harvest: Harvest) {
  if (!harvest.code?.trim()) throw new Error("El código de cosecha es obligatorio.");
  if (!harvest.farmId)
    throw new Error("Selecciona una finca registrada en el backend antes de sincronizar.");
  if (!harvest.producerId) throw new Error("No se encontró el productor asociado a la finca.");
  if (!harvest.process?.trim()) throw new Error("El proceso del café es obligatorio.");
  return {
    codigo_cosecha: harvest.code.trim(),
    finca_id: harvest.farmId,
    productor_id: harvest.producerId,
    variedad: harvest.variety,
    proceso: harvest.process,
    peso_inicial_kg: harvest.kg,
    fecha_inicio: harvest.startDate,
  };
}

export function phaseRequest(harvest: Harvest) {
  return { ...(harvest.phaseInput ?? {}), numero_fase: harvest.phase };
}

export function textEvidenceRequest(evidence: Evidence) {
  return {
    tipo_evidencia: "texto",
    titulo: evidence.title || undefined,
    contenido_texto: evidence.text,
  };
}

export function priceRequest(price: Price, harvest: Harvest) {
  if (!price.sellerId || !price.buyerId)
    throw new Error("Selecciona vendedor y comprador para registrar la transacción.");
  return {
    numero_fase: harvest.phase,
    vendedor_id: price.sellerId,
    comprador_id: price.buyerId,
    peso_negociado_kg: price.weightKg ?? harvest.kg,
    unidad_referencia: price.unit ?? "kg",
    precio_por_kg: price.perKg,
    moneda: price.currency ?? "COP",
    notas_transaccion: price.notes || undefined,
  };
}

export class CafeApi {
  readonly base: string;
  private readonly fetcher: typeof fetch;

  constructor(base = API_URL, fetcher: typeof fetch = fetch) {
    const trimmed = base.replace(/\/+$/, "");
    this.base = trimmed.endsWith("/api") ? trimmed : `${trimmed}/api`;
    this.fetcher = fetcher.bind(globalThis);
  }

  async request<T>(path: string, token?: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    if (token) headers.set("Authorization", `Bearer ${token}`);
    if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    const response = await this.fetcher(`${this.base}${path}`, {
      ...init,
      headers,
      signal: init.signal ?? AbortSignal.timeout(10000),
    });
    const body: unknown =
      response.status === 204 ? undefined : await response.json().catch(() => undefined);
    if (!response.ok) {
      const message =
        body && typeof body === "object" && "error" in body && typeof body.error === "string"
          ? body.error
          : `La API respondió ${response.status}.`;
      throw new Error(message);
    }
    return body as T;
  }

  login(email: string, password: string): Promise<{ token: string; user: ApiUser }> {
    return this.request("/auth/login", undefined, {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  }

  regions(token?: string): Promise<ApiRegion[]> {
    return this.request("/regiones", token);
  }

  register(payload: {
    nombre_completo: string;
    email: string;
    password: string;
    rol: ApiUser["rol"];
    region_id?: number;
    telefono?: string;
  }): Promise<ApiUser> {
    return this.request("/auth/register", undefined, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  farms(token: string): Promise<ApiFarm[]> {
    return this.request("/fincas", token);
  }

  createFarm(
    token: string,
    payload: {
      productor_id?: number;
      region_id: number;
      nombre_finca: string;
      vereda?: string;
      altitud_msnm: number;
      hectareas_cafe?: number;
      certificaciones?: string;
    },
  ): Promise<ApiFarm> {
    return this.request("/fincas", token, { method: "POST", body: JSON.stringify(payload) });
  }

  users(token: string): Promise<ApiParticipant[]> {
    return this.request("/usuarios", token);
  }

  harvests(token: string): Promise<ApiHarvest[]> {
    return this.request("/cosechas", token);
  }

  harvest(token: string, id: number): Promise<ApiHarvestDetail> {
    return this.request(`/cosechas/${id}`, token);
  }

  async loadSnapshot(token: string): Promise<
    Pick<Snapshot, "catalog" | "harvests" | "evidences" | "prices"> & {
      participants: ApiParticipant[];
    }
  > {
    const [regions, farms, summaries, users] = await Promise.all([
      this.regions(token),
      this.farms(token),
      this.harvests(token),
      this.users(token),
    ]);
    const details = await Promise.all(summaries.map((row) => this.harvest(token, row.id)));
    const regionNames = new Map(regions.map((region) => [region.id, region.nombre]));
    const farmRows = farms.map((farm) => mapFarm(farm, regionNames));
    const farmNames = new Map(farmRows.map((farm) => [farm.id, farm.name]));
    const harvestRows: Harvest[] = [];
    const evidences: Evidence[] = [];
    const prices: Price[] = [];
    for (const detail of details) {
      const mapped = mapHarvest(detail, farmNames, farmRows);
      harvestRows.push(mapped);
      for (const phase of detail.fases ?? []) {
        for (const evidence of phase.evidencias ?? [])
          evidences.push(mapEvidence(evidence, detail.id, phase.id, this.base));
      }
      for (const price of detail.trazabilidad_precios ?? [])
        prices.push(mapPrice(price, detail.id, users));
    }
    return {
      catalog: {
        regions: regions.map((region) => region.nombre),
        regionIds: Object.fromEntries(regions.map((region) => [region.nombre, region.id])),
        farms: farmRows,
      },
      harvests: harvestRows,
      evidences,
      prices,
      participants: users,
    };
  }
}

function mapFarm(row: ApiFarm, regionNames: Map<number, string>): Farm {
  return {
    id: row.id,
    name: row.nombre_finca,
    region: row.region?.nombre ?? regionNames.get(row.region_id) ?? "Región sin nombre",
    regionId: row.region_id,
    producerId: row.productor_id,
    owner: row.productor?.nombre_completo ?? "Productor",
    ...(row.vereda ? { vereda: row.vereda } : {}),
    altitude: row.altitud_msnm,
    ...(row.hectareas_cafe != null ? { hectares: row.hectareas_cafe } : {}),
    ...(row.certificaciones ? { certifications: row.certificaciones } : {}),
  };
}

function mapHarvest(
  row: ApiHarvestDetail,
  farmNames: Map<number | undefined, string>,
  farms: Farm[],
): Harvest {
  const farm = farms.find((item) => item.id === row.finca_id);
  return {
    id: String(row.id),
    serverId: row.id,
    farmId: row.finca_id,
    producerId: row.productor_id,
    code: row.codigo_cosecha,
    process: row.proceso,
    startDate: row.fecha_inicio.slice(0, 10),
    name: row.codigo_cosecha,
    farm: farmNames.get(row.finca_id) ?? `Finca ${row.finca_id}`,
    region: farm?.region ?? "Región sin nombre",
    variety: row.variedad,
    kg: row.peso_actual_kg,
    phase: row.fase_actual,
    price: row.trazabilidad_precios?.at(-1)?.precio_por_kg ?? 0,
    owner: farm?.owner ?? "Productor",
    syncStatus: "synced",
    createdAt: row.fecha_inicio,
  };
}

function mapEvidence(row: ApiEvidence, harvestId: number, phaseId: number, base: string): Evidence {
  const fileBase = base.replace(/\/api\/?$/, "");
  const remoteUrl = row.archivo_url
    ? new URL(row.archivo_url, `${fileBase}/`).toString()
    : undefined;
  return {
    id: String(row.id),
    serverId: row.id,
    phaseServerId: phaseId,
    harvestId: String(harvestId),
    type:
      row.tipo_evidencia === "texto" ? "text" : row.tipo_evidencia === "foto" ? "photo" : "audio",
    text: row.contenido_texto ?? row.titulo ?? "",
    ...(row.titulo ? { title: row.titulo } : {}),
    ...(row.duracion_segundos != null ? { durationSeconds: row.duracion_segundos } : {}),
    ...(remoteUrl ? { remoteUrl } : {}),
    createdAt: row.created_at,
    syncStatus: "synced",
  };
}

function mapPrice(row: ApiPrice, harvestId: number, users: ApiParticipant[]): Price {
  const buyer = users.find((user) => user.id === row.comprador_id);
  return {
    id: String(row.id),
    serverId: row.id,
    harvestId: String(harvestId),
    perKg: row.precio_por_kg,
    weightKg: row.peso_negociado_kg,
    sellerId: row.vendedor_id,
    buyerId: row.comprador_id,
    unit: row.unidad_referencia ?? "kg",
    currency: row.moneda,
    ...(row.notas_transaccion ? { notes: row.notas_transaccion } : {}),
    role: buyer?.rol ?? "productor",
    date: row.fecha_transaccion,
    syncStatus: "synced",
  };
}
