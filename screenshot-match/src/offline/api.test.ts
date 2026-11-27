import { describe, expect, it, vi } from "vitest";
import { CafeApi, harvestRequest, phaseRequest, priceRequest, textEvidenceRequest } from "./api";
import type { Harvest, Price } from "./model";

const harvest: Harvest = {
  id: "local-harvest",
  code: "CC-HUILA-001",
  farmId: 7,
  producerId: 12,
  name: "Microlote",
  farm: "La Esperanza",
  region: "Huila",
  owner: "Productora",
  variety: "Castillo",
  process: "lavado",
  startDate: "2026-11-27",
  kg: 1250,
  phase: 3,
  phaseInput: {
    numero_fase: 3,
    fecha_inicio: "2026-11-27T00:00:00.000Z",
    peso_entrada_kg: 1250,
    peso_salida_kg: 1180,
    observaciones: "Fermentación controlada",
    datos_tecnicos: { horas: 36 },
  },
  price: 14000,
  syncStatus: "pending",
  createdAt: "2026-11-27T10:00:00.000Z",
};

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("backend request mappings", () => {
  it("maps all harvest, phase, evidence and price parameters to the API contract", () => {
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
      date: "2026-11-27T10:00:00.000Z",
      syncStatus: "pending",
    };

    expect(harvestRequest(harvest)).toEqual({
      codigo_cosecha: "CC-HUILA-001",
      finca_id: 7,
      productor_id: 12,
      variedad: "Castillo",
      proceso: "lavado",
      peso_inicial_kg: 1250,
      fecha_inicio: "2026-11-27",
    });
    expect(phaseRequest(harvest)).toEqual(harvest.phaseInput);
    expect(
      textEvidenceRequest({
        id: "note",
        harvestId: harvest.id,
        type: "text",
        text: "Registro de calidad",
        title: "Control de calidad",
        createdAt: harvest.createdAt,
        syncStatus: "pending",
      }),
    ).toEqual({
      tipo_evidencia: "texto",
      titulo: "Control de calidad",
      contenido_texto: "Registro de calidad",
    });
    expect(priceRequest(price, harvest)).toEqual({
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

  it("loads authenticated backend records and maps IDs, catalog fields, evidence and prices", async () => {
    const fetcher = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.endsWith("/regiones"))
        return response([{ id: 2, nombre: "Huila", departamento: "Huila" }]);
      if (url.endsWith("/fincas"))
        return response([
          {
            id: 7,
            productor_id: 12,
            region_id: 2,
            nombre_finca: "La Esperanza",
            vereda: "El Roble",
            altitud_msnm: 1850,
            hectareas_cafe: 2.5,
            certificaciones: "Orgánica",
            productor: {
              id: 12,
              nombre_completo: "Ana Productora",
              email: "ana@example.com",
              rol: "productor",
            },
          },
        ]);
      if (url.endsWith("/cosechas"))
        return response([
          {
            id: 42,
            codigo_cosecha: "CC-HUILA-001",
            finca_id: 7,
            productor_id: 12,
            variedad: "Castillo",
            proceso: "lavado",
            peso_actual_kg: 1180,
            fase_actual: 3,
            fecha_inicio: "2026-11-20",
          },
        ]);
      if (url.endsWith("/usuarios"))
        return response([{ id: 15, nombre_completo: "Luis Intermediario", rol: "intermediario" }]);
      if (url.endsWith("/cosechas/42"))
        return response({
          id: 42,
          codigo_cosecha: "CC-HUILA-001",
          finca_id: 7,
          productor_id: 12,
          variedad: "Castillo",
          proceso: "lavado",
          peso_actual_kg: 1180,
          fase_actual: 3,
          fecha_inicio: "2026-11-20",
          fases: [
            {
              id: 81,
              numero_fase: 3,
              fecha_inicio: "2026-11-21T00:00:00Z",
              evidencias: [
                {
                  id: 91,
                  cosecha_fase_id: 81,
                  tipo_evidencia: "foto",
                  titulo: "Muestra del lote",
                  archivo_url: "/uploads/sample.jpg",
                  created_at: "2026-11-22T00:00:00Z",
                },
              ],
            },
          ],
          trazabilidad_precios: [
            {
              id: 101,
              cosecha_id: 42,
              vendedor_id: 12,
              comprador_id: 15,
              peso_negociado_kg: 1000,
              unidad_referencia: "kg",
              precio_por_kg: 15000,
              moneda: "COP",
              fecha_transaccion: "2026-11-23T00:00:00Z",
            },
          ],
        });
      throw new Error(`Unexpected request: ${url}`);
    });
    const api = new CafeApi("http://api.test", fetcher);

    const snapshot = await api.loadSnapshot("jwt-token");

    expect(snapshot.catalog.regions).toEqual(["Huila"]);
    expect(snapshot.catalog.farms[0]).toMatchObject({
      id: 7,
      regionId: 2,
      producerId: 12,
      name: "La Esperanza",
      owner: "Ana Productora",
      altitude: 1850,
      hectares: 2.5,
      certifications: "Orgánica",
    });
    expect(snapshot.harvests[0]).toMatchObject({
      id: "42",
      serverId: 42,
      farmId: 7,
      producerId: 12,
      kg: 1180,
      phase: 3,
      process: "lavado",
    });
    expect(snapshot.evidences[0]).toMatchObject({
      id: "91",
      phaseServerId: 81,
      harvestId: "42",
      type: "photo",
      remoteUrl: "http://api.test/uploads/sample.jpg",
    });
    expect(snapshot.prices[0]).toMatchObject({
      id: "101",
      sellerId: 12,
      buyerId: 15,
      weightKg: 1000,
      perKg: 15000,
      currency: "COP",
    });
    expect(fetcher).toHaveBeenCalledTimes(5);
    for (const [, init] of fetcher.mock.calls) {
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer jwt-token");
    }
  });

  it("returns backend error details instead of treating failed requests as success", async () => {
    const api = new CafeApi(
      "http://api.test",
      vi.fn(async () => response({ error: "token inválido" }, 401)),
    );
    await expect(api.harvests("expired")).rejects.toThrow("token inválido");
  });

  it("supports registration and public region lookup without credentials", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response({ id: 21, rol: "productor" }, 201))
      .mockResolvedValueOnce(response([{ id: 2, nombre: "Huila", departamento: "Huila" }]));
    const api = new CafeApi("http://api.test", fetcher);
    const payload = {
      nombre_completo: "Ana Productora",
      email: "ana@example.com",
      password: "password-seguro",
      rol: "productor" as const,
      region_id: 2,
      telefono: "3001234567",
    };

    await api.register(payload);
    await api.regions();

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.contexts[0]).toBe(globalThis);
    expect(fetcher.mock.contexts[1]).toBe(globalThis);
    const [registerUrl, registerInit] = fetcher.mock.calls[0]!;
    expect(registerUrl).toBe("http://api.test/api/auth/register");
    expect(registerInit?.method).toBe("POST");
    expect(JSON.parse(String(registerInit?.body))).toEqual(payload);
    expect(new Headers(registerInit?.headers).has("Authorization")).toBe(false);
    const [regionsUrl, regionsInit] = fetcher.mock.calls[1]!;
    expect(regionsUrl).toBe("http://api.test/api/regiones");
    expect(new Headers(regionsInit?.headers).has("Authorization")).toBe(false);
  });

  it("creates a farm with all supported fields and the authenticated token", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => response({ id: 8 }));
    const api = new CafeApi("http://api.test/api/", fetcher);
    const payload = {
      productor_id: 12,
      region_id: 2,
      nombre_finca: "El Roble",
      vereda: "La Loma",
      altitud_msnm: 1900,
      hectareas_cafe: 3.25,
      certificaciones: "Orgánica",
    };

    await api.createFarm("jwt-token", payload);

    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe("http://api.test/api/fincas");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual(payload);
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer jwt-token");
  });
});
