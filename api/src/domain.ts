export type Role = 'customer' | 'provider' | 'admin';
export type Status = 'requested' | 'accepted' | 'en_route' | 'in_service' | 'completed' | 'cancelled';
export type Actor = { id: string; role: Role };
export type OrderState = { customer_id: string; provider_id: string | null; status: Status };
export type Decision = 'ok' | 'forbidden' | 'conflict';
const next: Partial<Record<Status, Status>> = {accepted:'en_route', en_route:'in_service', in_service:'completed'};
export function canTransition(order: OrderState, actor: Actor, target: Status): Decision {
  if (target === 'accepted') {
    if (actor.role !== 'provider') return 'forbidden';
    return order.status === 'requested' && order.provider_id === null ? 'ok' : 'conflict';
  }
  if (target === 'cancelled') {
    if (actor.role !== 'customer' || actor.id !== order.customer_id) return 'forbidden';
    return order.status === 'requested' ? 'ok' : 'conflict';
  }
  if (actor.role !== 'provider' || actor.id !== order.provider_id) return 'forbidden';
  return next[order.status] === target ? 'ok' : 'conflict';
}
export function canTrack(order: OrderState, actor: Actor): Decision {
  if (actor.role !== 'provider' || actor.id !== order.provider_id) return 'forbidden';
  return ['en_route','in_service'].includes(order.status) ? 'ok' : 'conflict';
}
export function validCoordinates(lat: unknown, lng: unknown): boolean {
  return typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}
export function canReview(order: OrderState, actor: Actor): Decision {
  if (actor.role !== 'customer' || actor.id !== order.customer_id) return 'forbidden';
  return order.status === 'completed' ? 'ok' : 'conflict';
}
