export const roles = ['Productor', 'Intermediario', 'Centro de Acopio', 'Exportadora', 'Comprador Exterior', 'Administrador'] as const;
export const phases = ['Cosecha', 'Beneficio', 'Secado', 'Acopio', 'Exportación', 'Entrega'] as const;
export type SyncStatus = 'synced' | 'pending';
export type ApiRole = 'productor' | 'intermediario' | 'centro_acopio' | 'exportadora' | 'comprador_exterior' | 'admin';
export interface ApiUser { id: number; nombre_completo: string; email: string; rol: ApiRole; region_id?: number | null; }
export interface Farm { id?: number; name: string; region: string; owner: string; regionId?: number; producerId?: number; vereda?: string; altitude?: number; hectares?: number; certifications?: string; }
export interface PhaseInput { numero_fase: number; fecha_inicio?: string; fecha_fin?: string; peso_entrada_kg?: number; peso_salida_kg?: number; observaciones?: string; datos_tecnicos?: Record<string, unknown>; }
export interface Harvest { id: string; serverId?: number; farmId?: number; producerId?: number; code?: string; process?: string; startDate?: string; name: string; farm: string; region: string; variety: string; kg: number; phase: number; price: number; owner: string; phaseInput?: PhaseInput; syncStatus: SyncStatus; createdAt: string; }
export interface Evidence { id: string; serverId?: number; phaseServerId?: number; harvestId: string; type: 'photo' | 'audio' | 'text'; text: string; title?: string; durationSeconds?: number; mediaId?: string; remoteUrl?: string; createdAt: string; syncStatus: SyncStatus; }
export interface Price { id: string; serverId?: number; harvestId: string; perKg: number; weightKg?: number; sellerId?: number; buyerId?: number; unit?: 'kg' | 'bulto_62_5kg' | 'bulto_70kg' | 'carga_125kg'; currency?: string; notes?: string; role: string; date: string; syncStatus: SyncStatus; }
export interface QueueItem { id: string; entityId: string; kind: 'harvest' | 'phase' | 'evidence' | 'price'; label: string; payload: Harvest | Evidence | Price; createdAt: string; attempts: number; lastError?: string; }
export interface Catalog { regions: string[]; regionIds?: Record<string, number>; farms: Farm[]; }
export interface Snapshot { harvests: Harvest[]; evidences: Evidence[]; prices: Price[]; queue: QueueItem[]; catalog: Catalog; }
export function roleForPhase(phase: number): ApiRole {
  if (phase <= 1) return 'productor';
  if (phase === 2) return 'intermediario';
  if (phase === 3) return 'centro_acopio';
  if (phase === 4) return 'exportadora';
  return 'comprador_exterior';
}
export function canManagePhase(role: ApiRole | undefined, phase: number): boolean {
  return role === 'admin' || (role !== undefined && role === roleForPhase(phase));
}
export function canCreateFarm(role: ApiRole | undefined): boolean {
  return role === 'productor' || role === 'admin';
}
export function canCreateHarvest(role: ApiRole | undefined): boolean {
  return canCreateFarm(role);
}
export function equivalents(perKg: number) { return { kg: perKg, bulto625: perKg * 62.5, bulto70: perKg * 70, carga125: perKg * 125 }; }
export function money(value: number) { return new Intl.NumberFormat('es-CO', {style: 'currency', currency: 'COP', maximumFractionDigits: 0}).format(value); }
export function canAdvance(phase: number) { return phase >= 1 && phase < 6; }