import { beforeEach, describe, expect, it, vi } from "vitest";
import { sendItem } from "./syncQueue";
import type { Evidence, Harvest, Price, QueueItem } from "./model";

const mocks = vi.hoisted(() => ({
  database: vi.fn(),
  get: vi.fn(),
  put: vi.fn(),
  mediaBlob: vi.fn(),
}));

vi.mock("./db", () => ({
  database: mocks.database,
  mediaBlob: mocks.mediaBlob,
}));

const harvest: Harvest = {
  id: "local-harvest",
  serverId: 42,
  farmId: 7,
  producerId: 12,
  code: "CC-HUILA-001",
  process: "lavado",
  startDate: "2026-11-27",
  name: "Microlote",
  farm: "La Esperanza",
  region: "Huila",
  owner: "Ana Productora",
  variety: "Castillo",
  kg: 1250,
  phase: 3,
  price: 14000,
  syncStatus: "pending",
  createdAt: "2026-11-27T10:00:00.000Z",
};

function queueItem<T extends QueueItem["payload"]>(
  kind: QueueItem["kind"],
  entityId: string,
  payload: T,
): QueueItem {
  return {
    id: "queue-item",
    kind,
    entityId,
    label: "Test API request",
    payload,
    createdAt: "2026-11-27T10:00:00.000Z",
    attempts: 0,
  };
}

function response(body: unknown, status = 201) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("backend outbox requests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.database.mockResolvedValue({ get: mocks.get, put: mocks.put });
    mocks.get.mockImplementation(async (store: string) => {
      if (store === "harvests") return harvest;
      if (store === "evidences") return evidence;
      return price;
    });
    mocks.put.mockResolvedValue(undefined);
  });

  it("creates a harvest with its real farm and producer IDs", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => response({ id: 142 }));
    const item = queueItem("harvest", harvest.id, harvest);

    await sendItem(item, "http://api.test/api", "token", fetcher);

    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe("http://api.test/api/cosechas");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer token");
    expect(JSON.parse(String(init?.body))).toEqual({
      codigo_cosecha: "CC-HUILA-001",
      finca_id: 7,
      productor_id: 12,
      variedad: "Castillo",
      proceso: "lavado",
      peso_inicial_kg: 1250,
      fecha_inicio: "2026-11-27",
    });
    expect(mocks.put).toHaveBeenCalledWith("harvests", { ...harvest, serverId: 142 });
  });

  it("submits a phase then resolves the current backend phase before evidence upload", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response({ id: 81 }))
      .mockResolvedValueOnce(
        response(
          {
            id: 42,
            fases: [{ id: 81, numero_fase: 3 }],
          },
          200,
        ),
      )
      .mockResolvedValueOnce(response({ id: 91 }));
    const phase: Harvest = {
      ...harvest,
      phaseInput: {
        numero_fase: 3,
        fecha_inicio: "2026-11-27T00:00:00.000Z",
        peso_entrada_kg: 1250,
        peso_salida_kg: 1180,
        observaciones: "Fermentación controlada",
        datos_tecnicos: { horas: 36 },
      },
    };
    mocks.get.mockImplementation(async (store: string) => {
      if (store === "harvests") return phase;
      return evidence;
    });
    const phaseItem = queueItem("phase", harvest.id, phase);

    await sendItem(phaseItem, "http://api.test", "token", fetcher);

    const [phaseUrl, phaseInit] = fetcher.mock.calls[0]!;
    expect(phaseUrl).toBe("http://api.test/api/cosechas/42/fases");
    expect(JSON.parse(String(phaseInit?.body))).toEqual(phase.phaseInput);

    const evidence: Evidence = {
      id: "local-evidence",
      harvestId: harvest.id,
      type: "text",
      text: "Muestra con humedad controlada",
      title: "Control de calidad",
      createdAt: harvest.createdAt,
      syncStatus: "pending",
    };
    mocks.get.mockImplementation(async (store: string) => {
      if (store === "harvests") return phase;
      return evidence;
    });
    const evidenceItem = queueItem("evidence", evidence.id, evidence);
    await sendItem(evidenceItem, "http://api.test", "token", fetcher);

    expect(fetcher.mock.calls[1]?.[0]).toBe("http://api.test/api/cosechas/42");
    expect(fetcher.mock.calls[2]?.[0]).toBe("http://api.test/api/cosechas/42/fases/81/evidencias");
    expect(JSON.parse(String(fetcher.mock.calls[2]?.[1]?.body))).toEqual({
      tipo_evidencia: "texto",
      titulo: "Control de calidad",
      contenido_texto: "Muestra con humedad controlada",
    });
    expect(mocks.put).toHaveBeenCalledWith("evidences", {
      ...evidence,
      serverId: 91,
      phaseServerId: 81,
    });
  });

  it("uploads media as multipart with the backend evidence fields", async () => {
    const blob = new Blob(["image bytes"], { type: "image/png" });
    mocks.mediaBlob.mockResolvedValue(blob);
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response({ id: 42, fases: [{ id: 81, numero_fase: 3 }] }, 200))
      .mockResolvedValueOnce(response({ id: 92 }));
    const photo: Evidence = {
      id: "local-photo",
      harvestId: harvest.id,
      type: "photo",
      text: "Foto de la cosecha",
      title: "Café en secado",
      mediaId: "local-photo",
      createdAt: harvest.createdAt,
      syncStatus: "pending",
    };
    mocks.get.mockImplementation(async (store: string) => {
      if (store === "harvests") return harvest;
      return photo;
    });

    await sendItem(queueItem("evidence", photo.id, photo), "http://api.test", "token", fetcher);

    expect(fetcher.mock.calls[0]?.[0]).toBe("http://api.test/api/cosechas/42");
    const [url, init] = fetcher.mock.calls[1]!;
    expect(url).toBe("http://api.test/api/cosechas/42/fases/81/evidencias");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer token");
    expect(init?.body).toBeInstanceOf(FormData);
    const form = init?.body as FormData;
    expect(form.get("tipo_evidencia")).toBe("foto");
    expect(form.get("titulo")).toBe("Café en secado");
    expect(form.get("file")).toBeInstanceOf(File);
  });

  it("creates price trades with all required values and retains server errors", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => response({ error: "vendedor inválido" }, 400));
    const item = queueItem("price", "local-price", price);

    await expect(sendItem(item, "http://api.test", "token", fetcher)).rejects.toThrow(
      "vendedor inválido",
    );

    expect(fetcher.mock.calls[0]?.[0]).toBe("http://api.test/api/cosechas/42/precios");
    expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body))).toEqual({
      numero_fase: 3,
      vendedor_id: 12,
      comprador_id: 15,
      peso_negociado_kg: 1000,
      unidad_referencia: "bulto_62_5kg",
      precio_por_kg: 15000,
      moneda: "COP",
      notas_transaccion: "Lote verificado",
    });
  });
});

const evidence: Evidence = {
  id: "local-evidence",
  harvestId: harvest.id,
  type: "text",
  text: "Observación",
  createdAt: harvest.createdAt,
  syncStatus: "pending",
};

const price: Price = {
  id: "local-price",
  harvestId: harvest.id,
  perKg: 15000,
  weightKg: 1000,
  sellerId: 12,
  buyerId: 15,
  unit: "bulto_62_5kg",
  currency: "COP",
  notes: "Lote verificado",
  role: "Intermediario",
  date: harvest.createdAt,
  syncStatus: "pending",
};
