import {
  CafeApi,
  API_URL,
  harvestRequest,
  phaseRequest,
  priceRequest,
  textEvidenceRequest,
} from "./api";
import { database, mediaBlob } from "./db";
import type { Evidence, Harvest, Price, QueueItem } from "./model";

let running: Promise<{ sent: number; pending: number }> | null = null;

export async function sendItem(
  item: QueueItem,
  base: string,
  token: string,
  request: typeof fetch = fetch,
) {
  const db = await database();
  const api = new CafeApi(base, request);
  const localRecord = await getLocalRecord(db, item);
  const harvest =
    item.kind === "harvest" || item.kind === "phase"
      ? (localRecord as Harvest)
      : await db.get("harvests", (localRecord as Evidence | Price).harvestId);
  if (!harvest) throw new Error("La cosecha local asociada al cambio no está disponible.");

  if (item.kind === "harvest") {
    const response = await api.request<{ id: number }>("/cosechas", token, {
      method: "POST",
      body: JSON.stringify(harvestRequest(harvest)),
    });
    await db.put("harvests", { ...harvest, serverId: response.id });
  } else if (item.kind === "phase") {
    if (!harvest.serverId) throw new Error("Primero debe sincronizarse la cosecha.");
    await api.request(`/cosechas/${harvest.serverId}/fases`, token, {
      method: "POST",
      body: JSON.stringify(phaseRequest(harvest)),
    });
  } else if (item.kind === "evidence") {
    const evidence = localRecord as Evidence;
    if (!harvest.serverId) throw new Error("Primero debe sincronizarse la cosecha.");
    const details = await api.harvest(token, harvest.serverId);
    const phase = details.fases?.find((row) => row.numero_fase === harvest.phase);
    if (!phase) throw new Error("No se encontró la fase actual de la cosecha en el backend.");
    if (evidence.type === "text") {
      const response = await api.request<{ id: number }>(
        `/cosechas/${harvest.serverId}/fases/${phase.id}/evidencias`,
        token,
        {
          method: "POST",
          body: JSON.stringify(textEvidenceRequest(evidence)),
        },
      );
      await db.put("evidences", { ...evidence, serverId: response.id, phaseServerId: phase.id });
    } else {
      if (!evidence.mediaId) throw new Error("La evidencia local no está disponible.");
      const blob = await mediaBlob(evidence.mediaId);
      if (!blob) throw new Error("La evidencia local no está disponible.");
      if (blob.size > 15 * 1024 * 1024)
        throw new Error("El archivo supera el límite del backend de 15 MB.");
      const form = new FormData();
      form.append("file", blob, uploadName(evidence, blob));
      form.append("tipo_evidencia", evidence.type === "photo" ? "foto" : "audio");
      if (evidence.title) form.append("titulo", evidence.title);
      if (evidence.durationSeconds != null)
        form.append("duracion_segundos", String(evidence.durationSeconds));
      const response = await api.request<{ id: number }>(
        `/cosechas/${harvest.serverId}/fases/${phase.id}/evidencias`,
        token,
        { method: "POST", body: form },
      );
      await db.put("evidences", { ...evidence, serverId: response.id, phaseServerId: phase.id });
    }
  } else {
    const price = localRecord as Price;
    if (!harvest.serverId) throw new Error("Primero debe sincronizarse la cosecha.");
    const response = await api.request<{ id: number }>(
      `/cosechas/${harvest.serverId}/precios`,
      token,
      {
        method: "POST",
        body: JSON.stringify(priceRequest(price, harvest)),
      },
    );
    await db.put("prices", { ...price, serverId: response.id });
  }
}

async function getLocalRecord(db: Awaited<ReturnType<typeof database>>, item: QueueItem) {
  if (item.kind === "harvest" || item.kind === "phase") {
    const row = await db.get("harvests", item.entityId);
    if (!row) throw new Error("La cosecha local no está disponible.");
    return row;
  }
  const store = item.kind === "evidence" ? "evidences" : "prices";
  const row = await db.get(store, item.entityId);
  if (!row) throw new Error("El cambio local no está disponible.");
  return row;
}

function uploadName(evidence: Evidence, blob: Blob) {
  const extension =
    blob.type.split("/")[1]?.split(";")[0] || (evidence.type === "photo" ? "jpg" : "webm");
  return `${evidence.id}.${extension}`;
}

async function processQueue(base: string, token: string) {
  const db = await database();
  let sent = 0;
  const queue = (await db.getAll("queue")).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const item of queue) {
    try {
      await sendItem(item, base, token);
      const tx = db.transaction(["queue", "harvests", "evidences", "prices"], "readwrite");
      await tx.objectStore("queue").delete(item.id);
      const remaining = await tx.objectStore("queue").getAll();
      const store =
        item.kind === "evidence" ? "evidences" : item.kind === "price" ? "prices" : "harvests";
      if (!remaining.some((q) => q.entityId === item.entityId)) {
        const row = await tx.objectStore(store).get(item.entityId);
        if (row) await tx.objectStore(store).put({ ...row, syncStatus: "synced" });
      }
      const harvestId = "harvestId" in item.payload ? item.payload.harvestId : item.entityId;
      if (
        !remaining.some(
          (q) =>
            q.entityId === harvestId ||
            ("harvestId" in q.payload && q.payload.harvestId === harvestId),
        )
      ) {
        const harvest = await tx.objectStore("harvests").get(harvestId);
        if (harvest) await tx.objectStore("harvests").put({ ...harvest, syncStatus: "synced" });
      }
      await tx.done;
      sent++;
    } catch (error) {
      await db.put("queue", {
        ...item,
        attempts: item.attempts + 1,
        lastError: error instanceof Error ? error.message : "Error de conexión",
      });
      break;
    }
  }
  return { sent, pending: await db.count("queue") };
}

export function synchronize(base = API_URL, token?: string) {
  if (running) return running;
  running = (async () => {
    const db = await database();
    if (!token) return { sent: 0, pending: await db.count("queue") };
    return processQueue(base, token);
  })().finally(() => {
    running = null;
  });
  return running;
}
